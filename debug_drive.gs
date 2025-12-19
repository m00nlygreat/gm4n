// ===== Debug helpers (run manually via clasp run / Apps Script editor) =====

function debugLog_(label, value) {
  var text = '[' + label + ']\n' + (typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  Logger.log(text);
  return text;
}

/**
 * Lists ALL files in the user's App Data folder.
 * @return {string}
 */
function debugListAppDataAll() {
  var q = "trashed = false and 'appDataFolder' in parents";
  var files = [];
  var pageToken = null;
  do {
    var res = Drive.Files.list({
      q: q,
      maxResults: 100,
      pageToken: pageToken,
      fields: 'items(id,title,modifiedDate),nextPageToken'
    });
    if (res.items && res.items.length) files = files.concat(res.items);
    pageToken = res.nextPageToken;
  } while (pageToken);

  return debugLog_('debugListAppDataAll', { count: files.length, items: files });
}

/**
 * Lists only Gm4n request files.
 * @return {string}
 */
function debugListGm4nRequests() {
  var stubs = listRequestStubs_();
  return debugLog_('debugListGm4nRequests', { count: stubs.length, items: stubs });
}

/**
 * Reads a stored request by id.
 * @param {string} id
 * @return {string}
 */
function debugReadGm4nRequest(id) {
  var req = loadRequestById_(id);
  return debugLog_('debugReadGm4nRequest:' + id, req);
}

/**
 * Writes a small test file into appDataFolder.
 * @return {string}
 */
function debugWriteAppDataTestFile() {
  var payload = JSON.stringify(
    { hello: 'world', at: new Date().toISOString(), uuid: Utilities.getUuid() },
    null,
    2
  );
  var title = 'gm4n_debug_' + Utilities.getUuid() + '.json';
  var blob = Utilities.newBlob(payload, 'application/json', title);
  var created = Drive.Files.insert(
    { title: title, mimeType: 'application/json', parents: [{ id: 'appDataFolder' }] },
    blob
  );
  return debugLog_('debugWriteAppDataTestFile', created);
}

/**
 * Runs an arbitrary Drive v2 Files.list query (q) and returns the items.
 * @param {string} q
 * @return {string}
 */
function debugDriveQuery(q) {
  var res = Drive.Files.list({
    q: String(q || ''),
    maxResults: 100,
    fields: 'items(id,title,downloadUrl,modifiedDate),nextPageToken'
  });
  return debugLog_('debugDriveQuery', res);
}

/**
 * Lists request files and tries to download the first one (to validate downloadUrl + scopes).
 * @return {string}
 */
function debugProbeRequestDownload() {
  var files = (typeof listAppDataRequestFiles_ === 'function') ? listAppDataRequestFiles_() : [];
  var out = { count: files.length, first: files[0] || null, firstContent: null, error: null };
  if (!files.length) return debugLog_('debugProbeRequestDownload', out);

  try {
    out.firstContent = fetchDriveDownloadUrl_(files[0].downloadUrl);
  } catch (e) {
    out.error = String(e && e.message ? e.message : e);
  }
  return debugLog_('debugProbeRequestDownload', out);
}
