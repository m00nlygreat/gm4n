// ===== Storage: App Data Folder (Advanced Drive API) =====

var APPDATA_REQUEST_PREFIX_ = 'gm4n_request_';

function listRequestStubs_() {
  var files = listAppDataRequestFiles_();
  var stubs = [];

  for (var i = 0; i < files.length; i++) {
    var file = files[i];
    var inferredId = inferRequestIdFromTitle_(file.title);
    try {
      var req = readJsonFile_(file);
      if (!req) req = {};
      var id = req.id || inferredId;
      if (!id) continue;
      stubs.push({
        id: id,
        name: req.name || '(unnamed)',
        method: req.method || 'POST',
        endpoint: req.endpoint || ''
      });
    } catch (e) {
      if (!inferredId) continue;
      stubs.push({
        id: inferredId,
        name: '(unreadable)',
        method: '?',
        endpoint: file.title || '',
        error: String(e && e.message ? e.message : e)
      });
    }
  }

  stubs.sort(function (a, b) {
    return String(a.name).localeCompare(String(b.name));
  });

  return stubs;
}

function loadRequestById_(id) {
  var file = findAppDataRequestFileById_(id);
  if (!file) return null;
  var req = readJsonFile_(file);
  if (!req) return null;
  if (!req.id) req.id = id;
  return req;
}

function saveRequest_(req) {
  var id = req && req.id ? String(req.id) : Utilities.getUuid();
  req.id = id;

  req.createdAt = req.createdAt || new Date().toISOString();
  req.updatedAt = new Date().toISOString();

  var title = buildRequestTitle_(id);
  var existing = findAppDataRequestFileByTitle_(title);

  var payload = JSON.stringify(req, null, 2);
  var blob = Utilities.newBlob(payload, 'application/json', title);

  if (existing) {
    Drive.Files.update({ title: title, mimeType: 'application/json' }, existing.id, blob);
  } else {
    Drive.Files.insert(
      { title: title, mimeType: 'application/json', parents: [{ id: 'appDataFolder' }] },
      blob
    );
  }

  return id;
}

function deleteRequest_(id) {
  var file = findAppDataRequestFileById_(id);
  if (!file) return false;
  Drive.Files.trash(file.id);
  return true;
}

function buildRequestTitle_(id) {
  return APPDATA_REQUEST_PREFIX_ + String(id) + '.json';
}

function inferRequestIdFromTitle_(title) {
  title = String(title || '');
  if (title.indexOf(APPDATA_REQUEST_PREFIX_) !== 0) return '';
  var rest = title.slice(APPDATA_REQUEST_PREFIX_.length);
  if (rest.slice(-5) === '.json') rest = rest.slice(0, -5);
  return rest;
}

function findAppDataRequestFileById_(id) {
  return findAppDataRequestFileByTitle_(buildRequestTitle_(id));
}

function findAppDataRequestFileByTitle_(title) {
  var q = [
    "trashed = false",
    "'appDataFolder' in parents",
    "title = '" + escapeDriveQueryString_(title) + "'"
  ].join(' and ');

  var result = Drive.Files.list({ q: q, maxResults: 1, fields: 'items(id,title,downloadUrl)' });
  return result.items && result.items.length ? result.items[0] : null;
}

function listAppDataRequestFiles_() {
  var q = [
    "trashed = false",
    "'appDataFolder' in parents",
    "title contains '" + escapeDriveQueryString_(APPDATA_REQUEST_PREFIX_) + "'"
  ].join(' and ');

  var files = [];
  var pageToken = null;
  do {
    var res = Drive.Files.list({
      q: q,
      maxResults: 100,
      pageToken: pageToken,
      fields: 'items(id,title,downloadUrl),nextPageToken'
    });
    if (res.items && res.items.length) files = files.concat(res.items);
    pageToken = res.nextPageToken;
  } while (pageToken);

  return files;
}

function readJsonFile_(file) {
  if (!file || !file.downloadUrl) throw new Error('Missing downloadUrl');
  var content = fetchDriveDownloadUrl_(file.downloadUrl);
  return JSON.parse(content);
}

function fetchDriveDownloadUrl_(downloadUrl) {
  var resp = UrlFetchApp.fetch(downloadUrl, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  if (code >= 200 && code < 300) return resp.getContentText();
  throw new Error('Drive download failed: HTTP ' + code + ' ' + resp.getContentText());
}

function escapeDriveQueryString_(s) {
  return String(s).replace(/'/g, "\\'");
}
