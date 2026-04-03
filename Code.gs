// ===== Gm4n (Gmail Add-on) HTTP Request Registry UI (CardService) =====
var APP_VERSION_ = '25';

// Entry point: ONLY place that directly returns a Card
function buildAddOn(e) {
  rememberGmailContextFromEvent_(e);
  // Prune expired fallback ui_state if needed.
  getUiState_();
  var resume = tryBuildResumeCard_(e);
  if (resume) return resume;
  return listRequestsCard(e);
}

// ===== 1. List Card =====
function listRequestsCard(e) {
  var card = CardService.newCardBuilder();

  rememberGmailContextFromEvent_(e);
  clearUiStateIfNotExecute_();

  card.setHeader(
    CardService.newCardHeader()
      .setTitle('Gm4n')
      .setSubtitle('메일로 부르는 HTTP 요청 · v' + APP_VERSION_)
  );

  card.addSection(buildGmailContextSection_(e));

  // Some action events may not include host app context consistently.
  // Capture the IDs here and pass them through button parameters for robustness.
  var contextThreadId = getThreadIdFromEvent_(e);
  var contextMessageId = getMessageIdFromEvent_(e);

  var section = CardService.newCardSection();
  var requests = [];
  var listError = null;
  try {
    requests = listRequestStubs_();
  } catch (e) {
    listError = e;
  }

  if (listError) {
    section.addWidget(
      CardService.newTextParagraph().setText(
        '저장소에서 요청 목록을 불러오지 못했습니다.<br/>' +
          escapeHtml_(String(listError && listError.message ? listError.message : listError))
      )
    );
  } else if (requests.length === 0) {
    section.addWidget(
      CardService.newTextParagraph().setText('등록된 HTTP 요청이 없습니다.')
    );
  }

  requests.forEach(function (req) {
    section.addWidget(
      CardService.newKeyValue()
        .setTopLabel(req.method)
        .setContent(req.name)
        .setBottomLabel(req.endpoint)
    );

    var buttons = CardService.newButtonSet();
    buttons.addButton(
      CardService.newTextButton()
        .setText('실행')
        .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
        .setOnClickAction(
          CardService.newAction()
            .setFunctionName('openExecutePicker')
            .setParameters({ id: req.id, threadId: contextThreadId, messageId: contextMessageId })
        )
    );
    buttons.addButton(
      CardService.newTextButton()
        .setText('편집')
        .setOnClickAction(
          CardService.newAction()
            .setFunctionName('openEditForm')
            .setParameters({ id: req.id, threadId: contextThreadId, messageId: contextMessageId })
        )
    );
    section.addWidget(buttons);
  });

  card.addSection(section);

  var footer = CardService.newCardSection();
  footer.addWidget(
    CardService.newTextButton()
      .setText('새 HTTP 요청 등록')
      .setOnClickAction(
        CardService.newAction().setFunctionName('openCreateForm')
      )
  );

  card.addSection(footer);

  return card.build();
}

// ===== 2. Navigation handlers =====

function openCreateForm(e) {
  clearUiState_();
  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().pushCard(createFormCard())
    )
    .build();
}

function openEditForm(e) {
  clearUiState_();
  var req = loadRequestById_(e.parameters.id);
  if (!req) {
    return CardService.newActionResponseBuilder()
      .setNotification(
        CardService.newNotification().setText('요청을 찾지 못했습니다: ' + String(e.parameters.id))
      )
      .build();
  }
  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().pushCard(editFormCard(req))
    )
    .build();
}

function openExecutePicker(e) {
  var id = e && e.parameters && e.parameters.id ? String(e.parameters.id) : '';
  var req = id ? loadRequestById_(id) : null;
  if (!req) {
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText('요청을 찾지 못했습니다: ' + id))
      .build();
  }

  setExecuteUiState_(req.id, getThreadIdFromEvent_(e), getPreferredMessageIdFromEvent_(e));
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().pushCard(executePickerCard_(req, e)))
    .build();
}

function selectExecMessage(e) {
  var id = e && e.parameters && e.parameters.id ? String(e.parameters.id) : '';
  var req = id ? loadRequestById_(id) : null;
  if (!req) {
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText('요청을 찾지 못했습니다: ' + id))
      .build();
  }

  setExecuteUiState_(req.id, getThreadIdFromEvent_(e), getPreferredMessageIdFromEvent_(e));
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(executePickerCard_(req, e)))
    .build();
}

function backOneCardFromExecute() {
  clearUiState_();
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().popCard())
    .build();
}

function backOneCard() {
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().popCard())
    .build();
}

// ===== 3. Create/Edit Form Card =====
function createFormCard() {
  return requestFormCard({});
}

function editFormCard(req) {
  return requestFormCard(req);
}

/**
 * @param {Object} req
 * @param {Object=} options
 * @param {string=} options.previewBody
 * @param {string=} options.executionResult
 * @return {Card}
 */
function requestFormCard(req, options) {
  options = options || {};
  var isEdit = Boolean(req.id);

  var card = CardService.newCardBuilder();
  card.setHeader(
    CardService.newCardHeader()
      .setTitle(isEdit ? 'HTTP 요청 편집' : '새 HTTP 요청 등록')
  );

  var basic = CardService.newCardSection().setHeader('기본 정보');

  basic.addWidget(
    CardService.newTextInput()
      .setFieldName('name')
      .setTitle('요청 이름')
      .setValue(req.name || '')
  );

  basic.addWidget(
    CardService.newSelectionInput()
      .setType(CardService.SelectionInputType.RADIO_BUTTON)
      .setFieldName('method')
      .setTitle('HTTP Method')
      .setOnChangeAction(
        CardService.newAction()
          .setFunctionName('onConfigChange')
          .setParameters({ id: req.id || '' })
      )
      .addItem('GET', 'GET', req.method === 'GET')
      .addItem('POST', 'POST', !req.method || req.method === 'POST')
  );

  basic.addWidget(
    CardService.newTextInput()
      .setFieldName('endpoint')
      .setTitle('Endpoint URL')
      .setValue(req.endpoint || '')
  );

  var auth = CardService.newCardSection().setHeader('인증 / 헤더');

  auth.addWidget(
    CardService.newSelectionInput()
      .setType(CardService.SelectionInputType.DROPDOWN)
      .setFieldName('authType')
      .setTitle('인증 방식')
      .setOnChangeAction(
        CardService.newAction()
          .setFunctionName('onConfigChange')
          .setParameters({ id: req.id || '' })
      )
      .addItem('없음', 'none', !req.authType || req.authType === 'none')
      .addItem('Bearer Token (Authorization)', 'bearer', req.authType === 'bearer')
      .addItem('API Key (Header)', 'apiKeyHeader', req.authType === 'apiKeyHeader')
      .addItem('Basic (Authorization)', 'basic', req.authType === 'basic')
  );

  auth.addWidget(
    CardService.newSelectionInput()
      .setType(CardService.SelectionInputType.CHECK_BOX)
      .setFieldName('headersEnabled')
      .setTitle('추가 헤더')
      .setOnChangeAction(
        CardService.newAction()
          .setFunctionName('onConfigChange')
          .setParameters({ id: req.id || '' })
      )
      .addItem('사용', '1', Boolean(req.headersEnabled))
  );

  if (req.authType === 'bearer') {
    auth.addWidget(
      CardService.newTextInput()
        .setFieldName('authBearerToken')
        .setTitle('Bearer Token 템플릿')
        .setHint('예: {{plainBody}} / {{plainBodyJson}} 또는 고정 토큰 (gmail. 생략 가능)')
        .setValue(req.authBearerToken || '')
    );
  } else if (req.authType === 'apiKeyHeader') {
    auth.addWidget(
      CardService.newTextInput()
        .setFieldName('authApiKeyHeaderName')
        .setTitle('API Key 헤더 이름')
        .setHint('예: X-API-Key')
        .setValue(req.authApiKeyHeaderName || 'X-API-Key')
    );

    auth.addWidget(
      CardService.newTextInput()
        .setFieldName('authApiKeyValue')
        .setTitle('API Key 값 템플릿')
        .setHint('예: {{subject}} / {{subjectJson}} 또는 고정 키 (gmail. 생략 가능)')
        .setValue(req.authApiKeyValue || '')
    );
  } else if (req.authType === 'basic') {
    auth.addWidget(
      CardService.newTextInput()
        .setFieldName('authBasicUsername')
        .setTitle('Basic username 템플릿')
        .setValue(req.authBasicUsername || '')
    );

    auth.addWidget(
      CardService.newTextInput()
        .setFieldName('authBasicPassword')
        .setTitle('Basic password 템플릿')
        .setHint('주의: 현재는 평문 입력(보안 저장/마스킹 미구현)')
        .setValue(req.authBasicPassword || '')
    );
  }

  if (req.headersEnabled) {
    auth.addWidget(
      CardService.newTextInput()
        .setFieldName('headersTemplate')
        .setTitle('추가 헤더 (1줄 1개, "Key: Value")')
        .setHint('예: X-Trace-Id: {{threadId}} 또는 X-From: {{fromJson}} (gmail. 생략 가능)')
        .setMultiline(true)
        .setValue(req.headersTemplate || '')
    );
  }

  var query = null;
  if ((req.method || 'POST') === 'GET') {
    query = CardService.newCardSection().setHeader('Query');
    query.addWidget(
      CardService.newTextInput()
        .setFieldName('queryTemplate')
        .setTitle('Query Template (Input)')
        .setHint(
          '1줄 1개: key=value (value는 자동 URL 인코딩) · 변수: {{subject}}, {{from}}, {{to}}, {{date}}, {{snippet}}, {{plainBody}}, {{htmlBody}}, {{threadId}}, {{messageId}}, {{subjectJson}}, {{fromJson}}, {{toJson}}, {{dateJson}}, {{snippetJson}}, {{plainBodyJson}}, {{htmlBodyJson}}, {{threadIdJson}}, {{messageIdJson}} (gmail. 생략 가능)'
        )
        .setMultiline(true)
        .setValue(req.queryTemplate || '')
    );
  }

  var body = null;
  if ((req.method || 'POST') === 'POST') {
    body = CardService.newCardSection().setHeader('Body');
    body.addWidget(
      CardService.newSelectionInput()
        .setType(CardService.SelectionInputType.CHECK_BOX)
        .setFieldName('attachmentsEnabled')
        .setTitle('첨부파일 (files[])')
        .setOnChangeAction(
          CardService.newAction()
            .setFunctionName('onConfigChange')
            .setParameters({ id: req.id || '' })
        )
        .addItem('포함', '1', Boolean(req.attachmentsEnabled))
    );

    body.addWidget(
      CardService.newTextInput()
        .setFieldName('bodyTemplate')
        .setTitle('Body Template (Input)')
        .setHint(
          '변수: {{subject}}, {{from}}, {{to}}, {{date}}, {{snippet}}, {{plainBody}}, {{htmlBody}}, {{threadId}}, {{messageId}}, {{subjectJson}}, {{fromJson}}, {{toJson}}, {{dateJson}}, {{snippetJson}}, {{plainBodyJson}}, {{htmlBodyJson}}, {{threadIdJson}}, {{messageIdJson}} (gmail. 생략 가능)'
        )
        .setMultiline(true)
        .setValue(req.bodyTemplate || (isEdit ? '' : '{"subject":"{{subject}}"}'))
    );
  }

  var previewSection = null;
  if (options.previewBody != null) {
    previewSection = CardService.newCardSection().setHeader('요청 미리보기 (현재 스레드/메시지 기준)');
    previewSection.addWidget(
      CardService.newTextParagraph().setText(
        escapeHtml_(options.previewBody).replace(/\n/g, '<br/>')
      )
    );
  }

  var executionSection = null;
  if (options.executionResult != null) {
    executionSection = CardService.newCardSection().setHeader('실행 결과');
    executionSection.addWidget(
      CardService.newTextParagraph().setText(
        escapeHtml_(options.executionResult).replace(/\n/g, '<br/>')
      )
    );
  }

  var actions = CardService.newCardSection();

  actions.addWidget(
    CardService.newTextButton()
      .setText(isEdit ? '편집 저장' : '저장')
      .setOnClickAction(
        CardService.newAction()
          .setFunctionName('saveRequest')
          .setParameters({ id: req.id || '' })
      )
      .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
  );

  // 실행/미리보기는 "실행 화면"에서만 제공한다.

  if (isEdit) {
    actions.addWidget(
      CardService.newTextButton()
        .setText('삭제')
        .setOnClickAction(
          CardService.newAction()
            .setFunctionName('openDeleteConfirm')
            .setParameters({ id: req.id || '' })
        )
    );
  }

  actions.addWidget(
    CardService.newTextButton()
      .setText('취소')
      .setOnClickAction(
        CardService.newAction().setFunctionName('cancelAndBack')
      )
  );

  card.addSection(basic);
  card.addSection(auth);
  if (query) card.addSection(query);
  if (body) card.addSection(body);
  if (previewSection) card.addSection(previewSection);
  if (executionSection) card.addSection(executionSection);
  card.addSection(buildTemplateValidationSection_(req));
  card.addSection(actions);

  return card.build();
}

// ===== 4. Action handlers =====

function saveRequest(e) {
  var base = loadBaseRequestForEvent_(e);
  var req = buildRequestFromFormInput_(e, base);
  req = normalizeRequest_(req);
  var syntaxIssues = collectTemplateSyntaxIssues_(req);
  if (syntaxIssues.length) {
    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().updateCard(requestFormCard(req)))
      .setNotification(
        CardService.newNotification().setText('저장 실패: 템플릿 문법 오류 ' + syntaxIssues.length + '개')
      )
      .build();
  }
  var id = saveRequest_(req);
  var summaryParts = [];
  if (req.authType && req.authType !== 'none') summaryParts.push('인증: ' + req.authType);
  if (req.headersEnabled && req.headersTemplate) summaryParts.push('추가 헤더 있음');
  if (req.attachmentsEnabled) summaryParts.push('첨부파일 포함');
  if (req.bodyTemplate) summaryParts.push('Body 템플릿 있음');
  if (!summaryParts.length) summaryParts.push('설정 없음');
  var summary = summaryParts.join(', ');

  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(listRequestsCard(e)))
    .setStateChanged(true)
    .setNotification(
      CardService.newNotification().setText('저장되었습니다 · ' + id + ' · ' + summary)
    )
    .build();
}

function previewBody(e) {
  var base = loadBaseRequestForEvent_(e);
  var req = buildRequestFromFormInput_(e, base);

  var vars = gmailVarsFromEvent_(e);
  var renderedHeadersResult = renderHeadersTemplate_(req, vars);
  var renderedBody = req.bodyTemplate ? renderTemplate_(req.bodyTemplate, vars) : '';

  var previewText = buildPreviewText_(req, renderedHeadersResult, renderedBody, vars, vars._error);

  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().updateCard(
        requestFormCard(req, { previewBody: previewText })
      )
    )
    .build();
}

function previewExecute(e) {
  var base = loadBaseRequestForEvent_(e);
  if (!base || !base.id) {
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText('저장된 요청 id가 없습니다.'))
      .build();
  }

  var req = normalizeRequest_(base);
  setExecuteUiState_(req.id, getThreadIdFromEvent_(e), getPreferredMessageIdFromEvent_(e));

  var vars = gmailVarsFromEvent_(e);
  var renderedHeadersResult = renderHeadersTemplate_(req, vars);
  var renderedBody = req.bodyTemplate ? renderTemplate_(req.bodyTemplate, vars) : '';
  var previewText = buildPreviewText_(req, renderedHeadersResult, renderedBody, vars, vars._error);

  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().updateCard(executePickerCard_(req, e, { previewText: previewText }))
    )
    .build();
}

function openDeleteConfirm(e) {
  var id = e && e.parameters && e.parameters.id ? String(e.parameters.id) : '';
  var req = id ? loadRequestById_(id) : null;
  if (!req) {
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText('요청을 찾지 못했습니다: ' + id))
      .build();
  }

  var card = CardService.newCardBuilder();
  card.setHeader(CardService.newCardHeader().setTitle('삭제 확인'));
  var section = CardService.newCardSection();
  section.addWidget(
    CardService.newTextParagraph().setText(
      '다음 요청을 삭제(휴지통 이동)할까요?<br/>' +
        escapeHtml_((req.name || '(unnamed)') + ' · ' + (req.method || '') + ' ' + (req.endpoint || ''))
    )
  );

  var buttons = CardService.newButtonSet();
  buttons.addButton(
    CardService.newTextButton()
      .setText('삭제')
      .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
      .setOnClickAction(
        CardService.newAction()
          .setFunctionName('confirmDeleteRequest')
          .setParameters({ id: id })
      )
  );
  buttons.addButton(
    CardService.newTextButton()
      .setText('취소')
      .setOnClickAction(CardService.newAction().setFunctionName('cancelAndBack'))
  );
  section.addWidget(buttons);
  card.addSection(section);

  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().pushCard(card.build()))
    .build();
}

function confirmDeleteRequest(e) {
  var id = e && e.parameters && e.parameters.id ? String(e.parameters.id) : '';
  var ok = deleteRequest_(id);
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(listRequestsCard(e)))
    .setStateChanged(true)
    .setNotification(
      CardService.newNotification().setText(ok ? '삭제했습니다: ' + id : '삭제 대상이 없습니다: ' + id)
    )
    .build();
}

function cancelAndBack() {
  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().popToRoot()
    )
    .build();
}

function onConfigChange(e) {
  var base = loadBaseRequestForEvent_(e);
  var req = buildRequestFromFormInput_(e, base);
  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().updateCard(requestFormCard(req))
    )
    .build();
}

// ===== 5. Template helpers =====

function buildRequestFromFormInput_(e, baseReq) {
  var form = (e && e.formInput) || {};
  var headersEnabled = false;
  if (form.headersEnabled && Array.isArray(form.headersEnabled)) {
    headersEnabled = form.headersEnabled.indexOf('1') !== -1;
  } else if (form.headersEnabled && typeof form.headersEnabled === 'string') {
    headersEnabled = form.headersEnabled === '1';
  }

  var attachmentsEnabled = false;
  if (form.attachmentsEnabled && Array.isArray(form.attachmentsEnabled)) {
    attachmentsEnabled = form.attachmentsEnabled.indexOf('1') !== -1;
  } else if (form.attachmentsEnabled && typeof form.attachmentsEnabled === 'string') {
    attachmentsEnabled = form.attachmentsEnabled === '1';
  }

  var req = baseReq || {};
  req.id = req.id || '';

  if (form.name != null) req.name = String(form.name);
  if (form.method != null) req.method = String(form.method);
  if (form.endpoint != null) req.endpoint = String(form.endpoint);
  if (form.queryTemplate != null) req.queryTemplate = String(form.queryTemplate);

  if (form.authType != null) req.authType = String(form.authType);
  if (form.authBearerToken != null) req.authBearerToken = String(form.authBearerToken);
  if (form.authApiKeyHeaderName != null) req.authApiKeyHeaderName = String(form.authApiKeyHeaderName);
  if (form.authApiKeyValue != null) req.authApiKeyValue = String(form.authApiKeyValue);
  if (form.authBasicUsername != null) req.authBasicUsername = String(form.authBasicUsername);
  if (form.authBasicPassword != null) req.authBasicPassword = String(form.authBasicPassword);

  req.headersEnabled = headersEnabled;
  if (form.headersTemplate != null) req.headersTemplate = String(form.headersTemplate);

  req.attachmentsEnabled = attachmentsEnabled;

  if (form.bodyTemplate != null) req.bodyTemplate = String(form.bodyTemplate);

  req.name = req.name || '';
  req.method = req.method || 'POST';
  req.endpoint = req.endpoint || '';
  req.authType = req.authType || 'none';
  req.authBearerToken = req.authBearerToken || '';
  req.authApiKeyHeaderName = req.authApiKeyHeaderName || 'X-API-Key';
  req.authApiKeyValue = req.authApiKeyValue || '';
  req.authBasicUsername = req.authBasicUsername || '';
  req.authBasicPassword = req.authBasicPassword || '';
  req.headersTemplate = req.headersTemplate || '';
  req.bodyTemplate = req.bodyTemplate || '';
  req.queryTemplate = req.queryTemplate || '';
  req.attachmentsEnabled = Boolean(req.attachmentsEnabled);

  return req;
}

function gmailVarsFromEvent_(e) {
  var vars = {};
  var threadId = getThreadIdFromEvent_(e);
  vars['gmail.threadId'] = threadId || '';
  vars.threadId = vars['gmail.threadId'];
  vars['gmail.threadIdJson'] = jsonStringEscape_(vars['gmail.threadId']);
  vars.threadIdJson = vars['gmail.threadIdJson'];

  if (!threadId) {
    vars._error = '현재 컨텍스트에서 Gmail threadId를 찾지 못했습니다.';
    return vars;
  }

  var preferredMessageId = getPreferredMessageIdFromEvent_(e);
  var messageId = '';
  var thread = null;

  try {
    thread = GmailApp.getThreadById(threadId);
    messageId = pickMessageIdForThread_(thread, preferredMessageId);
  } catch (err) {
    vars._error = '스레드를 불러오지 못했습니다: ' + String(err && err.message ? err.message : err);
    return vars;
  }

  vars['gmail.messageId'] = messageId || '';
  vars.messageId = vars['gmail.messageId'];
  vars['gmail.messageIdJson'] = jsonStringEscape_(vars['gmail.messageId']);
  vars.messageIdJson = vars['gmail.messageIdJson'];
  if (!messageId) {
    vars._error = '스레드 안에서 메시지를 찾지 못했습니다.';
    return vars;
  }

  try {
    var message = GmailApp.getMessageById(messageId);
    vars['gmail.subject'] = message.getSubject() || '';
    vars['gmail.from'] = message.getFrom() || '';
    vars['gmail.to'] = message.getTo() || '';
    vars['gmail.date'] = formatDate_(message.getDate());
    vars['gmail.plainBody'] = message.getPlainBody() || '';
    vars['gmail.htmlBody'] = message.getBody() || '';
    vars['gmail.snippet'] = makeSnippet_(vars['gmail.plainBody']);

    vars.subject = vars['gmail.subject'];
    vars.from = vars['gmail.from'];
    vars.to = vars['gmail.to'];
    vars.date = vars['gmail.date'];
    vars.plainBody = vars['gmail.plainBody'];
    vars.htmlBody = vars['gmail.htmlBody'];
    vars.snippet = vars['gmail.snippet'];
    vars['gmail.subjectJson'] = jsonStringEscape_(vars['gmail.subject']);
    vars['gmail.fromJson'] = jsonStringEscape_(vars['gmail.from']);
    vars['gmail.toJson'] = jsonStringEscape_(vars['gmail.to']);
    vars['gmail.dateJson'] = jsonStringEscape_(vars['gmail.date']);
    vars['gmail.plainBodyJson'] = jsonStringEscape_(vars['gmail.plainBody']);
    vars['gmail.htmlBodyJson'] = jsonStringEscape_(vars['gmail.htmlBody']);
    vars['gmail.snippetJson'] = jsonStringEscape_(vars['gmail.snippet']);
    vars.subjectJson = vars['gmail.subjectJson'];
    vars.fromJson = vars['gmail.fromJson'];
    vars.toJson = vars['gmail.toJson'];
    vars.dateJson = vars['gmail.dateJson'];
    vars.plainBodyJson = vars['gmail.plainBodyJson'];
    vars.htmlBodyJson = vars['gmail.htmlBodyJson'];
    vars.snippetJson = vars['gmail.snippetJson'];
  } catch (err) {
    vars._error = '메일 내용을 불러오지 못했습니다: ' + String(err && err.message ? err.message : err);
  }

  return vars;
}

function buildGmailContextSection_(e) {
  var threadId = getThreadIdFromEvent_(e);

  var section = CardService.newCardSection().setHeader('현재 스레드');
  if (!threadId) {
    section.addWidget(
      CardService.newTextParagraph().setText(
        '현재 스레드 컨텍스트를 찾지 못했습니다.<br/>' +
          '- 메일 상세 화면(스레드/메시지를 연 상태)에서 애드온을 다시 열어보세요.<br/>' +
          '- (Gmail의 목록 화면에서는 threadId가 없을 수 있습니다.)'
      )
    );
    section.addWidget(
      CardService.newTextButton()
        .setText('새로고침')
        .setOnClickAction(CardService.newAction().setFunctionName('refreshHome'))
    );
    return section;
  }

  try {
    var thread = GmailApp.getThreadById(threadId);
    var subject = thread.getFirstMessageSubject() || '(제목 없음)';
    var count = thread.getMessageCount();
    var last = formatDate_(thread.getLastMessageDate());
    section.addWidget(
      CardService.newKeyValue()
        .setTopLabel('Subject')
        .setContent(subject)
        .setBottomLabel('메시지 ' + count + '개 · 마지막 ' + last)
    );
  } catch (err) {
    section.addWidget(
      CardService.newTextParagraph().setText(
        '메일 컨텍스트를 불러오지 못했습니다: ' +
          escapeHtml_(String(err && err.message ? err.message : err))
      )
    );
  }

  return section;
}

function refreshHome(e) {
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(listRequestsCard(e)))
    .setStateChanged(true)
    .build();
}

function getGmailContext_(e) {
  if (!e) return null;
  if (e.gmail) return e.gmail;
  if (e.commonEventObject && e.commonEventObject.gmail) return e.commonEventObject.gmail;
  if (e.commonEventObject && e.commonEventObject.hostApp && e.commonEventObject.hostApp.gmail) {
    return e.commonEventObject.hostApp.gmail;
  }
  return null;
}

function extractIdsFromEvent_(e) {
  var params = (e && e.parameters) || {};
  var gmail = getGmailContext_(e);

  var messageId = '';
  if (params.messageId || params.message_id) messageId = String(params.messageId || params.message_id);
  else if (gmail && (gmail.messageId || gmail.message_id)) messageId = String(gmail.messageId || gmail.message_id);

  var threadId = '';
  if (params.threadId || params.thread_id) threadId = String(params.threadId || params.thread_id);
  else if (gmail && (gmail.threadId || gmail.thread_id)) threadId = String(gmail.threadId || gmail.thread_id);

  return { messageId: messageId, threadId: threadId };
}

function getDirectThreadIdFromEvent_(e) {
  return String(extractIdsFromEvent_(e).threadId || '');
}

function getDirectMessageIdFromEvent_(e) {
  return String(extractIdsFromEvent_(e).messageId || '');
}

function rememberGmailContextFromEvent_(e) {
  var ids = extractIdsFromEvent_(e);
  if (!ids.messageId && !ids.threadId) return;

  var props = PropertiesService.getUserProperties();
  if (ids.messageId) props.setProperty('gm4n.last_message_id', String(ids.messageId));
  if (ids.threadId) props.setProperty('gm4n.last_thread_id', String(ids.threadId));
}

function getRememberedGmailContext_() {
  var props = PropertiesService.getUserProperties();
  return {
    messageId: String(props.getProperty('gm4n.last_message_id') || ''),
    threadId: String(props.getProperty('gm4n.last_thread_id') || '')
  };
}

function setExecuteUiState_(requestId, threadId, messageId) {
  requestId = String(requestId || '');
  if (!requestId) return;

  var payload = {
    screen: 'execute',
    requestId: requestId,
    threadId: String(threadId || ''),
    messageId: String(messageId || ''),
    at: new Date().toISOString()
  };

  CacheService.getUserCache().put('gm4n.ui_state', JSON.stringify(payload), 120);

  // Fallback (more reliable than cache across some reloads), expires quickly.
  var props = PropertiesService.getUserProperties();
  props.setProperty('gm4n.ui_state_fallback', JSON.stringify(payload));
  props.setProperty('gm4n.ui_state_fallback_ms', String(Date.now()));
}

function getUiState_() {
  var raw = CacheService.getUserCache().get('gm4n.ui_state');
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {}
  }

  // Fallback with TTL
  var props = PropertiesService.getUserProperties();
  var ms = 0;
  try {
    ms = Number(props.getProperty('gm4n.ui_state_fallback_ms') || '0');
  } catch (e2) {
    ms = 0;
  }
  if (!ms || Date.now() - ms > 2 * 60 * 1000) {
    clearUiState_();
    return null;
  }

  var raw2 = props.getProperty('gm4n.ui_state_fallback');
  if (!raw2) return null;
  try {
    return JSON.parse(raw2);
  } catch (e3) {
    return null;
  }
}

function clearUiState_() {
  CacheService.getUserCache().remove('gm4n.ui_state');
  var props = PropertiesService.getUserProperties();
  props.deleteProperty('gm4n.ui_state_fallback');
  props.deleteProperty('gm4n.ui_state_fallback_ms');
}

function clearUiStateIfNotExecute_() {
  var state = getUiState_();
  if (!state) return;
  if (state.screen !== 'execute') clearUiState_();
}

// NOTE: ui_state is stored in CacheService (TTL 120s), so it naturally expires
// and won't survive reopening Gmail.

function mergeEventParameters_(e, moreParams) {
  var out = e || {};
  out.parameters = out.parameters || {};
  for (var k in moreParams) {
    if (!Object.prototype.hasOwnProperty.call(moreParams, k)) continue;
    out.parameters[k] = String(moreParams[k]);
  }
  return out;
}

function tryBuildResumeCard_(e) {
  var state = getUiState_();
  if (!state || state.screen !== 'execute' || !state.requestId) return null;

  // Expire after 15 minutes to avoid getting "stuck" in an old screen.
  try {
    var ageMs = Date.now() - new Date(state.at).getTime();
    if (ageMs > 15 * 60 * 1000) {
      clearUiState_();
      return null;
    }
  } catch (err) {}

  var req = loadRequestById_(state.requestId);
  if (!req) {
    clearUiState_();
    return null;
  }

  var currentThreadId = getDirectThreadIdFromEvent_(e);
  if (!currentThreadId) {
    // If we can't confirm the current thread, don't auto-resume.
    return null;
  }
  if (currentThreadId && state.threadId && String(currentThreadId) !== String(state.threadId)) {
    // The user is on a different thread now; don't auto-resume.
    return null;
  }

  var remembered = getRememberedGmailContext_();
  var threadId = currentThreadId || state.threadId || remembered.threadId;
  var eventMessageId = getDirectMessageIdFromEvent_(e);
  // Keep the last message the user selected inside the add-on.
  // Gmail UI expand/collapse often does not provide (or does not change) messageId.
  var messageId = (state.messageId ? String(state.messageId) : '') || eventMessageId || remembered.messageId;

  if (!threadId) return null;

  // Update stored state to keep it fresh, but don't override messageId unless empty.
  setExecuteUiState_(req.id, threadId, messageId);

  var mergedEvent = mergeEventParameters_(e, {
    id: req.id,
    threadId: threadId,
    messageId: messageId
  });

  return executePickerCard_(req, mergedEvent);
}

function getThreadIdFromEvent_(e) {
  if (e && e.parameters && (e.parameters.threadId || e.parameters.thread_id)) {
    return String(e.parameters.threadId || e.parameters.thread_id);
  }

  var gmail = getGmailContext_(e);
  var threadId = gmail && (gmail.threadId || gmail.thread_id) ? String(gmail.threadId || gmail.thread_id) : '';
  if (threadId) return threadId;

  var messageId = '';
  if (e && e.parameters && (e.parameters.messageId || e.parameters.message_id)) {
    messageId = String(e.parameters.messageId || e.parameters.message_id);
  } else {
    messageId = gmail && (gmail.messageId || gmail.message_id) ? String(gmail.messageId || gmail.message_id) : '';
  }
  if (!messageId) {
    var rememberedNoMsg = getRememberedGmailContext_();
    return String(rememberedNoMsg.threadId || '');
  }
  try {
    var msg = GmailApp.getMessageById(messageId);
    var t = msg.getThread();
    return t ? String(t.getId()) : '';
  } catch (err) {
    var rememberedErr = getRememberedGmailContext_();
    return String(rememberedErr.threadId || '');
  }
}

function getMessageIdFromEvent_(e) {
  if (e && e.parameters && (e.parameters.messageId || e.parameters.message_id)) {
    return String(e.parameters.messageId || e.parameters.message_id);
  }
  var gmail = getGmailContext_(e);
  var messageId = gmail && (gmail.messageId || gmail.message_id) ? String(gmail.messageId || gmail.message_id) : '';
  if (messageId) return messageId;
  return String(getRememberedGmailContext_().messageId || '');
}

function getPreferredMessageIdFromEvent_(e) {
  if (e && e.parameters && e.parameters.messageId) return String(e.parameters.messageId);
  return getMessageIdFromEvent_(e);
}

function pickMessageIdForThread_(thread, preferredMessageId) {
  var messages = thread ? thread.getMessages() : [];
  if (preferredMessageId) {
    for (var i = 0; i < messages.length; i++) {
      if (String(messages[i].getId()) === String(preferredMessageId)) return String(preferredMessageId);
    }
  }
  if (!messages.length) return '';
  return String(messages[messages.length - 1].getId());
}

function truncateOneLine_(text, maxLen) {
  var s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, Math.max(0, maxLen - 1)) + '…';
}

function executePickerCard_(req, e, options) {
  options = options || {};
  var card = CardService.newCardBuilder();
  card.setHeader(CardService.newCardHeader().setTitle('실행'));

  var threadId = getThreadIdFromEvent_(e);
  if (!threadId) {
    var noCtx = CardService.newCardSection();
    noCtx.addWidget(
      CardService.newTextParagraph().setText(
        '현재 스레드 컨텍스트를 찾지 못했습니다.<br/>' +
          '- 메일 상세 화면(스레드/메시지를 연 상태)에서 애드온을 다시 열어보세요.'
      )
    );
    noCtx.addWidget(
      CardService.newTextButton()
        .setText('새로고침')
        .setOnClickAction(CardService.newAction().setFunctionName('refreshHome'))
    );
    noCtx.addWidget(
      CardService.newTextButton()
        .setText('뒤로')
        .setOnClickAction(CardService.newAction().setFunctionName('backOneCardFromExecute'))
    );
    card.addSection(noCtx);
    return card.build();
  }

  var thread = null;
  try {
    thread = GmailApp.getThreadById(threadId);
  } catch (err) {
    var errSection = CardService.newCardSection();
    errSection.addWidget(
      CardService.newTextParagraph().setText(
        '스레드를 불러오지 못했습니다: ' + escapeHtml_(String(err && err.message ? err.message : err))
      )
    );
    errSection.addWidget(
      CardService.newTextButton()
        .setText('뒤로')
        .setOnClickAction(CardService.newAction().setFunctionName('backOneCardFromExecute'))
    );
    card.addSection(errSection);
    return card.build();
  }

  var messages = thread.getMessages();
  var maxItems = 20;
  var preferredId = getPreferredMessageIdFromEvent_(e);

  // Render order: chronological (oldest -> newest).
  // Show recent maxItems; if preferredId is outside that range, include it without changing ordering.
  var idToIndex = {};
  for (var mi = 0; mi < messages.length; mi++) {
    idToIndex[String(messages[mi].getId())] = mi;
  }

  var start = Math.max(0, messages.length - maxItems);
  var toRender = [];
  var seen = {};
  for (var i0 = start; i0 < messages.length; i0++) {
    var m0 = messages[i0];
    var m0Id = String(m0.getId());
    toRender.push(m0);
    seen[m0Id] = true;
  }

  if (preferredId) {
    var pId = String(preferredId);
    if (!seen[pId] && Object.prototype.hasOwnProperty.call(idToIndex, pId)) {
      var pIndex = idToIndex[pId];
      toRender.push(messages[pIndex]);
      seen[pId] = true;
    }
  }

  toRender.sort(function (a, b) {
    var ai = idToIndex[String(a.getId())];
    var bi = idToIndex[String(b.getId())];
    return ai - bi;
  });

  var defaultId =
    (preferredId && seen[String(preferredId)])
      ? String(preferredId)
      : (toRender.length ? String(toRender[toRender.length - 1].getId()) : '');

  var headerSection = CardService.newCardSection();
  headerSection.addWidget(
    CardService.newTextParagraph().setText(
      escapeHtml_(truncateOneLine_(req.name || '(unnamed)', 60)) +
        ' [' +
        escapeHtml_((req.method || '').toUpperCase()) +
        ']'
    )
  );
  headerSection.addWidget(CardService.newDivider());
  headerSection.addWidget(
    CardService.newTextParagraph().setText(
      escapeHtml_(truncateOneLine_(thread.getFirstMessageSubject() || '(제목 없음)', 80))
    )
  );
  headerSection.addWidget(
    CardService.newTextParagraph().setText(escapeHtml_(truncateOneLine_(threadId, 32)))
  );
  card.addSection(headerSection);

  var select = CardService.newCardSection();

  for (var i = 0; i < toRender.length; i++) {
    var msg = toRender[i];
    var msgId = String(msg.getId());
    var isSelected = String(msgId) === String(defaultId);

    var from = truncateOneLine_(msg.getFrom(), 40);
    var when = formatDate_(msg.getDate());
    var snippet = '';
    try {
      snippet = truncateOneLine_(makeSnippet_(msg.getPlainBody()), 140);
    } catch (err) {
      snippet = '';
    }
    if (!snippet) snippet = '(내용 없음)';

    var metaLabel = from + ' · ' + when;

    // Main line: message content preview (bigger / more important)
    var rowText = escapeHtml_(snippet);
    if (isSelected) rowText = '<b>✅ ' + rowText + '</b>';

    var row = CardService.newDecoratedText()
      .setText(rowText)
      .setBottomLabel(metaLabel)
      .setOnClickAction(
        CardService.newAction()
          .setFunctionName('selectExecMessage')
          .setParameters({ id: req.id || '', threadId: threadId, messageId: msgId })
      );

    select.addWidget(
      row
    );
  }

  card.addSection(select);

  var actions = CardService.newCardSection();
  var buttons = CardService.newButtonSet();
  buttons.addButton(
    CardService.newTextButton()
      .setText('미리보기')
      .setOnClickAction(
        CardService.newAction().setFunctionName('previewExecute').setParameters({ id: req.id || '', threadId: threadId, messageId: defaultId })
      )
  );
  buttons.addButton(
    CardService.newTextButton()
      .setText('실행')
      .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
      .setOnClickAction(
        CardService.newAction().setFunctionName('executeRequest').setParameters({ id: req.id || '', threadId: threadId, messageId: defaultId })
      )
  );
  buttons.addButton(
    CardService.newTextButton()
      .setText('편집')
      .setOnClickAction(
        CardService.newAction().setFunctionName('openEditForm').setParameters({ id: req.id || '', threadId: threadId, messageId: defaultId })
      )
  );
  buttons.addButton(
    CardService.newTextButton()
      .setText('뒤로')
      .setOnClickAction(CardService.newAction().setFunctionName('backOneCardFromExecute'))
  );
  actions.addWidget(buttons);
  card.addSection(actions);

  if (options.previewText != null) {
    var previewSection = CardService.newCardSection().setHeader('요청 미리보기 (선택 메시지 기준)');
    previewSection.addWidget(
      CardService.newTextParagraph().setText(
        escapeHtml_(String(options.previewText)).replace(/\n/g, '<br/>')
      )
    );
    card.addSection(previewSection);
  }

  if (options.executionResult != null) {
    var execSection = CardService.newCardSection().setHeader('실행 결과');
    execSection.addWidget(
      CardService.newTextParagraph().setText(
        escapeHtml_(String(options.executionResult)).replace(/\n/g, '<br/>')
      )
    );
    card.addSection(execSection);
  }

  return card.build();
}

function makeSnippet_(plainBody) {
  var s = String(plainBody || '');
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length <= 200) return s;
  return s.slice(0, 200) + '…';
}

function renderTemplate_(template, vars) {
  return String(template).replace(/\{\{\s*([a-zA-Z0-9_.\-]+)\s*\}\}/g, function (_, key) {
    if (Object.prototype.hasOwnProperty.call(vars, key)) return String(vars[key]);
    return '';
  });
}

function buildTemplateValidationSection_(req) {
  var section = CardService.newCardSection().setHeader('템플릿 문법 검사');
  var issues = collectTemplateSyntaxIssues_(req);
  if (!issues.length) {
    section.addWidget(CardService.newTextParagraph().setText('문법 문제 없음'));
    return section;
  }

  var lines = ['오류 ' + issues.length + '개'];
  for (var i = 0; i < issues.length; i++) lines.push('- ' + issues[i]);
  section.addWidget(
    CardService.newTextParagraph().setText(escapeHtml_(lines.join('\n')).replace(/\n/g, '<br/>'))
  );
  return section;
}

function collectTemplateSyntaxIssues_(req) {
  var issues = [];
  req = req || {};
  var method = String(req.method || 'POST').toUpperCase();

  if (req.authType === 'bearer') collectTemplateSyntaxIssuesFromText_(issues, 'Bearer Token', req.authBearerToken);
  if (req.authType === 'apiKeyHeader') {
    collectTemplateSyntaxIssuesFromText_(issues, 'API Key Header Name', req.authApiKeyHeaderName);
    collectTemplateSyntaxIssuesFromText_(issues, 'API Key Value', req.authApiKeyValue);
  }
  if (req.authType === 'basic') {
    collectTemplateSyntaxIssuesFromText_(issues, 'Basic Username', req.authBasicUsername);
    collectTemplateSyntaxIssuesFromText_(issues, 'Basic Password', req.authBasicPassword);
  }
  if (req.headersEnabled) collectTemplateSyntaxIssuesFromText_(issues, '추가 헤더', req.headersTemplate);
  if (method === 'GET') collectTemplateSyntaxIssuesFromText_(issues, 'Query Template', req.queryTemplate);
  if (method === 'POST') collectTemplateSyntaxIssuesFromText_(issues, 'Body Template', req.bodyTemplate);

  return issues;
}

function collectTemplateSyntaxIssuesFromText_(issues, fieldName, text) {
  text = String(text || '');
  if (!text) return;

  var cursor = 0;
  while (cursor < text.length) {
    var open = text.indexOf('{{', cursor);
    var close = text.indexOf('}}', cursor);

    if (close !== -1 && (open === -1 || close < open)) {
      issues.push(fieldName + ': 닫는 토큰(}})이 먼저 있습니다.');
      cursor = close + 2;
      continue;
    }
    if (open === -1) break;

    close = text.indexOf('}}', open + 2);
    if (close === -1) {
      issues.push(fieldName + ': 여는 토큰({{)에 대응되는 닫는 토큰(}})이 없습니다.');
      break;
    }

    var raw = text.slice(open + 2, close);
    var key = raw.trim();
    if (!key) {
      issues.push(fieldName + ': 빈 치환 키는 허용되지 않습니다.');
    } else if (/\s/.test(key)) {
      issues.push(fieldName + ': 치환 키 내부 공백/줄바꿈은 허용되지 않습니다. (' + key + ')');
    } else if (!/^[a-zA-Z0-9_.-]+$/.test(key)) {
      issues.push(fieldName + ': 치환 키에 허용되지 않는 문자가 있습니다. (' + key + ')');
    }

    cursor = close + 2;
  }
}

function jsonStringEscape_(value) {
  return JSON.stringify(String(value == null ? '' : value)).slice(1, -1);
}

function renderHeadersTemplate_(req, vars) {
  var mergedHeaders = {};
  var warnings = [];

  var authResult = buildAuthHeaders_(req, vars);
  mergedHeaders = mergeHeaders_(mergedHeaders, authResult.headers);
  warnings = warnings.concat(authResult.warnings);

  if (req.headersEnabled) {
    var extraResult = parseHeadersLines_(req.headersTemplate, vars);
    mergedHeaders = mergeHeaders_(mergedHeaders, extraResult.headers);
    warnings = warnings.concat(extraResult.warnings);
  }

  return {
    authType: req.authType || 'none',
    headers: mergedHeaders,
    warnings: warnings
  };
}

function buildAuthHeaders_(req, vars) {
  var headers = {};
  var warnings = [];
  var authType = (req.authType || 'none') + '';

  if (authType === 'bearer') {
    var token = renderTemplate_(req.authBearerToken || '', vars).trim();
    if (!token) warnings.push('authType=bearer 인데 Bearer Token이 비어있습니다.');
    else headers.Authorization = 'Bearer ' + token;
  } else if (authType === 'apiKeyHeader') {
    var name = renderTemplate_(req.authApiKeyHeaderName || 'X-API-Key', vars).trim();
    var value = renderTemplate_(req.authApiKeyValue || '', vars).trim();
    if (!name) warnings.push('authType=apiKeyHeader 인데 헤더 이름이 비어있습니다.');
    else if (!value) warnings.push('authType=apiKeyHeader 인데 API Key 값이 비어있습니다.');
    else headers[name] = value;
  } else if (authType === 'basic') {
    var user = renderTemplate_(req.authBasicUsername || '', vars);
    var pass = renderTemplate_(req.authBasicPassword || '', vars);
    if (!user || !pass) warnings.push('authType=basic 인데 username/password가 비어있습니다.');
    else headers.Authorization = 'Basic ' + Utilities.base64Encode(user + ':' + pass);
  }

  return { headers: headers, warnings: warnings };
}

function parseHeadersLines_(text, vars) {
  var headers = {};
  var warnings = [];
  var lines = String(text || '').split(/\r?\n/);

  for (var i = 0; i < lines.length; i++) {
    var line = String(lines[i] || '').trim();
    if (!line) continue;
    if (line.indexOf('#') === 0) continue;

    var idx = line.indexOf(':');
    if (idx <= 0) {
      warnings.push('헤더 형식 오류(콜론 없음): ' + line);
      continue;
    }

    var rawName = line.slice(0, idx).trim();
    var rawValue = line.slice(idx + 1).trim();
    var name = renderTemplate_(rawName, vars).trim();
    var value = renderTemplate_(rawValue, vars);

    if (!name) {
      warnings.push('헤더 이름이 비어있습니다: ' + line);
      continue;
    }
    headers[name] = value;
  }

  return { headers: headers, warnings: warnings };
}

function mergeHeaders_(a, b) {
  a = a || {};
  b = b || {};
  for (var k in b) {
    if (!Object.prototype.hasOwnProperty.call(b, k)) continue;
    a[k] = b[k];
  }
  return a;
}

function buildPreviewText_(req, renderedHeadersResult, renderedBody, vars, errorMessage) {
  var parts = [];
  if (errorMessage) parts.push('[주의] ' + errorMessage);

  parts.push('Method: ' + (req.method || ''));
  if ((req.method || '').toUpperCase() === 'GET' && req.queryTemplate) {
    parts.push('Endpoint: ' + buildUrlWithQuery_(req.endpoint || '', req.queryTemplate, vars || {}).url);
  } else {
    parts.push('Endpoint: ' + (req.endpoint || ''));
  }
  parts.push('AuthType: ' + (renderedHeadersResult.authType || 'none'));

  if (renderedHeadersResult.warnings && renderedHeadersResult.warnings.length) {
    parts.push('');
    parts.push('Warnings:');
    for (var i = 0; i < renderedHeadersResult.warnings.length; i++) {
      parts.push('- ' + renderedHeadersResult.warnings[i]);
    }
  }

  parts.push('');
  parts.push('Headers (rendered):');
  var headers = renderedHeadersResult.headers || {};
  var keys = Object.keys(headers).sort();
  if (!keys.length) parts.push('(없음)');
  for (var j = 0; j < keys.length; j++) {
    var key = keys[j];
    parts.push(key + ': ' + String(headers[key]));
  }

  parts.push('');
  parts.push('Body (rendered):');
  if (!renderedBody) parts.push('(비어있음)');
  else parts.push(renderedBody);

  var combined = parts.join('\n');
  return truncate_(combined, errorMessage ? 2000 : 4000);
}

function executeRequest(e) {
  var base = loadBaseRequestForEvent_(e);
  if (!base || !base.id) {
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText('저장된 요청 id가 없습니다.'))
      .build();
  }

  var req = normalizeRequest_(base);
  setExecuteUiState_(req.id, getThreadIdFromEvent_(e), getPreferredMessageIdFromEvent_(e));

  var vars = gmailVarsFromEvent_(e);
  var headersResult = renderHeadersTemplate_(req, vars);
  var body = req.bodyTemplate ? renderTemplate_(req.bodyTemplate, vars) : '';

  var resultText = runHttpRequest_(req, headersResult, body, vars);

  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().updateCard(
        executePickerCard_(req, e, { executionResult: resultText })
      )
    )
    .build();
}

function runHttpRequest_(req, headersResult, body, vars) {
  if (headersResult && headersResult.warnings && headersResult.warnings.length) {
    // Keep going, but include warnings in the output.
  }

  var method = String(req.method || 'POST').toUpperCase();
  if (method !== 'GET' && method !== 'POST') return '[오류] 지원하지 않는 method: ' + method;

  var url = String(req.endpoint || '').trim();
  if (!url) return '[오류] Endpoint URL이 비어있습니다.';
  if (url.indexOf('http://') !== 0 && url.indexOf('https://') !== 0) {
    return '[오류] Endpoint URL은 http(s):// 로 시작해야 합니다: ' + url;
  }

  var queryWarnings = [];
  if (method === 'GET' && req.queryTemplate) {
    var built = buildUrlWithQuery_(url, req.queryTemplate, vars);
    url = built.url;
    queryWarnings = built.warnings;
  }

  var headers = (headersResult && headersResult.headers) ? headersResult.headers : {};
  var options = {
    method: method,
    headers: headers,
    muteHttpExceptions: true
  };

  if (method === 'POST') {
    var wantsAttachments = Boolean(req.attachmentsEnabled);
    var payload = body || '';

    if (wantsAttachments) {
      var messageId = '';
      if (vars && (vars.messageId || vars['gmail.messageId'])) {
        messageId = String(vars.messageId || vars['gmail.messageId']);
      }

      var files = [];
      if (messageId) {
        try {
          var msg = GmailApp.getMessageById(messageId);
          files = msg.getAttachments({ includeInlineImages: false, includeAttachments: true }) || [];
        } catch (err) {
          return '[오류] 첨부파일을 불러오지 못했습니다: ' + String(err && err.message ? err.message : err);
        }
      }

      var multipartHeaders = splitContentTypeHeader_(headers);
      var bodyContentType = String(multipartHeaders.contentType || '').trim() || 'application/json; charset=utf-8';
      var normalizedBody = normalizeJsonPayloadIfNeeded_(payload, bodyContentType);
      if (normalizedBody.error) return normalizedBody.error;
      payload = normalizedBody.payload;
      var mp = buildMultipartRequest_(payload, files, multipartHeaders.contentType);
      options.payload = mp.payload;
      options.contentType = mp.contentType;
      options.headers = multipartHeaders.headers;
    } else {
      if (payload) options.payload = payload;

      var hasContentType = false;
      var contentType = '';
      for (var k in headers) {
        if (!Object.prototype.hasOwnProperty.call(headers, k)) continue;
        if (String(k).toLowerCase() === 'content-type') {
          hasContentType = true;
          contentType = String(headers[k] || '').trim();
          break;
        }
      }
      if (!hasContentType && payload) {
        options.contentType = 'application/json; charset=utf-8';
        contentType = options.contentType;
      }

      var normalizedPayload = normalizeJsonPayloadIfNeeded_(payload, contentType);
      if (normalizedPayload.error) return normalizedPayload.error;
      payload = normalizedPayload.payload;
      if (payload) options.payload = payload;
    }
  }

  try {
    var resp = UrlFetchApp.fetch(url, options);
    var code = resp.getResponseCode();
    var text = resp.getContentText();
    var headerLines = [];

    if (headersResult && headersResult.warnings && headersResult.warnings.length) {
      headerLines.push('Warnings:');
      for (var i = 0; i < headersResult.warnings.length; i++) headerLines.push('- ' + headersResult.warnings[i]);
      headerLines.push('');
    }
    if (queryWarnings && queryWarnings.length) {
      headerLines.push('Warnings:');
      for (var q = 0; q < queryWarnings.length; q++) headerLines.push('- ' + queryWarnings[q]);
      headerLines.push('');
    }

    headerLines.push('HTTP ' + code);
    headerLines.push('URL: ' + url);
    headerLines.push('');
    headerLines.push('Response (first 4000 chars):');
    headerLines.push(truncate_(text, 4000));
    return headerLines.join('\n');
  } catch (err) {
    var msg = String(err && err.message ? err.message : err);
    return [
      '[오류] 요청 실행에 실패했습니다.',
      msg,
      '',
      '참고: Google Workspace Add-on은 UrlFetchApp 호출 대상 도메인이 `appsscript.json`의 `urlFetchWhitelist`에 포함되어야 합니다.'
    ].join('\n');
  }
}

function truncate_(text, maxChars) {
  text = String(text || '');
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars) + '\n…(truncated)';
}

function escapeHtml_(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate_(date) {
  if (!date) return '';
  try {
    return Utilities.formatDate(new Date(date), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  } catch (e) {
    return String(date);
  }
}

function loadBaseRequestForEvent_(e) {
  var id = e && e.parameters && e.parameters.id ? String(e.parameters.id) : '';
  if (!id) return {};
  var stored = loadRequestById_(id);
  if (!stored) return { id: id };
  return stored;
}

function normalizeRequest_(req) {
  req.authType = req.authType || 'none';
  if (req.authType !== 'bearer') req.authBearerToken = '';
  if (req.authType !== 'apiKeyHeader') {
    req.authApiKeyHeaderName = req.authApiKeyHeaderName || 'X-API-Key';
    req.authApiKeyValue = '';
  }
  if (req.authType !== 'basic') {
    req.authBasicUsername = '';
    req.authBasicPassword = '';
  }
  if (!req.headersEnabled) req.headersTemplate = '';
  if ((req.method || 'POST').toUpperCase() !== 'POST') req.attachmentsEnabled = false;
  req.attachmentsEnabled = Boolean(req.attachmentsEnabled);
  req.queryTemplate = req.queryTemplate || '';
  return req;
}

function buildUrlWithQuery_(endpointUrl, queryTemplate, vars) {
  endpointUrl = String(endpointUrl || '').trim();
  var parsed = buildQueryStringFromTemplate_(queryTemplate, vars || {});
  var qs = parsed.queryString;
  var warnings = parsed.warnings;
  if (!qs) return { url: endpointUrl, warnings: warnings };

  var hashIdx = endpointUrl.indexOf('#');
  var base = hashIdx >= 0 ? endpointUrl.slice(0, hashIdx) : endpointUrl;
  var frag = hashIdx >= 0 ? endpointUrl.slice(hashIdx) : '';

  var sep = '?';
  if (base.indexOf('?') >= 0) sep = '&';
  if (base.slice(-1) === '?' || base.slice(-1) === '&') sep = '';

  return { url: base + sep + qs + frag, warnings: warnings };
}

function buildQueryStringFromTemplate_(text, vars) {
  var warnings = [];
  var pairs = [];
  var lines = String(text || '').split(/\r?\n/);

  for (var i = 0; i < lines.length; i++) {
    var line = String(lines[i] || '').trim();
    if (!line) continue;
    if (line.indexOf('#') === 0) continue;

    var idx = line.indexOf('=');
    if (idx <= 0) {
      warnings.push('Query 형식 오류(= 없음): ' + line);
      continue;
    }

    var rawKey = line.slice(0, idx).trim();
    var rawValue = line.slice(idx + 1).trim();
    var key = renderTemplate_(rawKey, vars).trim();
    var value = renderTemplate_(rawValue, vars);

    if (!key) {
      warnings.push('Query key가 비어있습니다: ' + line);
      continue;
    }

    pairs.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(value)));
  }

  return { queryString: pairs.join('&'), warnings: warnings };
}

function isJsonContentType_(contentType) {
  var ct = String(contentType || '').toLowerCase();
  return ct.indexOf('application/json') >= 0 || ct.indexOf('+json') >= 0;
}

function normalizeJsonPayloadIfNeeded_(payload, contentType) {
  var text = String(payload || '');
  if (!text.trim()) return { payload: text, error: '' };
  if (!isJsonContentType_(contentType)) return { payload: text, error: '' };

  try {
    JSON.parse(text);
    return { payload: text, error: '' };
  } catch (err) {
    var sanitized = escapeControlCharsInJsonStrings_(text);
    if (sanitized.changed) {
      try {
        JSON.parse(sanitized.text);
        return { payload: sanitized.text, error: '' };
      } catch (ignored) {
        // keep original parse error message below
      }
    }

    var msg = String(err && err.message ? err.message : err);
    return {
      payload: text,
      error: [
        '[오류] Body JSON이 유효하지 않습니다.',
        msg,
        '',
        '힌트: JSON 문자열 필드는 {{...Json}} 변수를 사용하세요. 예: {{plainBodyJson}}, {{fromJson}}'
      ].join('\n')
    };
  }
}

function escapeControlCharsInJsonStrings_(text) {
  var out = [];
  var inString = false;
  var escaped = false;
  var changed = false;

  for (var i = 0; i < text.length; i++) {
    var ch = text.charAt(i);
    var code = text.charCodeAt(i);

    if (!inString) {
      out.push(ch);
      if (ch === '"') inString = true;
      continue;
    }

    if (escaped) {
      out.push(ch);
      escaped = false;
      continue;
    }

    if (ch === '\\') {
      out.push(ch);
      escaped = true;
      continue;
    }

    if (ch === '"') {
      out.push(ch);
      inString = false;
      continue;
    }

    if (code < 0x20) {
      changed = true;
      if (code === 8) out.push('\\b');
      else if (code === 9) out.push('\\t');
      else if (code === 10) out.push('\\n');
      else if (code === 12) out.push('\\f');
      else if (code === 13) out.push('\\r');
      else out.push('\\u' + ('000' + code.toString(16)).slice(-4));
      continue;
    }

    out.push(ch);
  }

  return { text: out.join(''), changed: changed };
}

function splitContentTypeHeader_(headers) {
  var out = {};
  var contentType = '';
  for (var k in headers) {
    if (!Object.prototype.hasOwnProperty.call(headers, k)) continue;
    if (String(k).toLowerCase() === 'content-type') {
      if (!contentType) contentType = String(headers[k] || '').trim();
      continue;
    }
    out[k] = headers[k];
  }
  return {
    headers: out,
    contentType: contentType
  };
}

function buildMultipartRequest_(bodyText, blobs, bodyContentType) {
  var boundary = 'gm4n_' + Utilities.getUuid().replace(/-/g, '');
  var crlf = '\r\n';
  var resolvedBodyContentType = String(bodyContentType || '').trim() || 'application/json; charset=utf-8';

  var bytes = [];
  function pushString(s) {
    var b = Utilities.newBlob(String(s)).getBytes();
    for (var i = 0; i < b.length; i++) bytes.push(b[i]);
  }
  function pushBytes(arr) {
    for (var i = 0; i < arr.length; i++) bytes.push(arr[i]);
  }

  // Text part: body
  pushString('--' + boundary + crlf);
  pushString('Content-Disposition: form-data; name="body"' + crlf);
  pushString('Content-Type: ' + resolvedBodyContentType + crlf + crlf);
  pushString(String(bodyText || ''));
  pushString(crlf);

  // File parts: files[]
  blobs = blobs || [];
  for (var i = 0; i < blobs.length; i++) {
    var blob = blobs[i];
    if (!blob) continue;
    var filename = String(blob.getName ? blob.getName() : '') || ('file_' + (i + 1));
    var mime = String(blob.getContentType ? blob.getContentType() : '') || 'application/octet-stream';

    pushString('--' + boundary + crlf);
    pushString(
      'Content-Disposition: form-data; name="files[]"; filename="' +
        filename.replace(/"/g, '') +
        '"' +
        crlf
    );
    pushString('Content-Type: ' + mime + crlf + crlf);
    pushBytes(blob.getBytes());
    pushString(crlf);
  }

  pushString('--' + boundary + '--' + crlf);

  return {
    contentType: 'multipart/form-data; boundary=' + boundary,
    payload: bytes
  };
}
