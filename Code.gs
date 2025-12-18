// ===== Gm4n (Gmail Add-on) HTTP Request Registry UI (CardService) =====

// Entry point: ONLY place that directly returns a Card
function buildAddOn(e) {
  return listRequestsCard();
}

// ===== 1. List Card =====
function listRequestsCard() {
  var card = CardService.newCardBuilder();

  card.setHeader(
    CardService.newCardHeader()
      .setTitle('Gm4n')
      .setSubtitle('메일로 부르는 HTTP 요청')
  );

  var section = CardService.newCardSection();
  var requests = loadRequestStubs();

  if (requests.length === 0) {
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
        .setButton(
          CardService.newTextButton()
            .setText('편집')
            .setOnClickAction(
              CardService.newAction()
                .setFunctionName('openEditForm')
                .setParameters({ id: req.id })
            )
        )
    );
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
  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().pushCard(createFormCard())
    )
    .build();
}

function openEditForm(e) {
  var req = loadRequestById(e.parameters.id);
  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().pushCard(editFormCard(req))
    )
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
      .addItem('GET', 'GET', req.method === 'GET')
      .addItem('POST', 'POST', !req.method || req.method === 'POST')
  );

  basic.addWidget(
    CardService.newTextInput()
      .setFieldName('endpoint')
      .setTitle('Endpoint URL')
      .setValue(req.endpoint || '')
  );

  var body = CardService.newCardSection().setHeader('Body');

  body.addWidget(
    CardService.newTextParagraph().setText(
      [
        'Gmail 컨텍스트 변수를 조립해 Body를 직접 구성할 수 있습니다.',
        '예: {"subject":"{{gmail.subject}}","from":"{{gmail.from}}"}',
        '지원: {{gmail.subject}}, {{gmail.from}}, {{gmail.to}}, {{gmail.date}}, {{gmail.snippet}}, {{gmail.plainBody}}, {{gmail.htmlBody}}, {{gmail.threadId}}, {{gmail.messageId}}'
      ].join('<br/>')
    )
  );

  body.addWidget(
    CardService.newTextInput()
      .setFieldName('bodyTemplate')
      .setTitle('Body 템플릿 (JSON/텍스트)')
      .setHint('예: {"subject":"{{gmail.subject}}"}')
      .setMultiline(true)
      .setValue(req.bodyTemplate || '')
  );

  var previewSection = null;
  if (options.previewBody != null) {
    previewSection = CardService.newCardSection().setHeader('Body 미리보기 (현재 메일 기준)');
    previewSection.addWidget(
      CardService.newTextParagraph().setText(
        escapeHtml_(options.previewBody).replace(/\n/g, '<br/>')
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

  actions.addWidget(
    CardService.newTextButton()
      .setText('Body 미리보기')
      .setOnClickAction(
        CardService.newAction()
          .setFunctionName('previewBody')
          .setParameters({ id: req.id || '' })
      )
  );

  actions.addWidget(
    CardService.newTextButton()
      .setText('취소')
      .setOnClickAction(
        CardService.newAction().setFunctionName('cancelAndBack')
      )
  );

  card.addSection(basic);
  card.addSection(body);
  if (previewSection) card.addSection(previewSection);
  card.addSection(actions);

  return card.build();
}

// ===== 4. Action handlers =====

function saveRequest(e) {
  var req = requestFromFormInput_(e);
  var summary = req.bodyTemplate ? 'Body 템플릿 포함' : 'Body 템플릿 없음';

  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().popToRoot())
    .setNotification(
      CardService.newNotification().setText('저장되었습니다 (stub) · ' + summary)
    )
    .build();
}

function previewBody(e) {
  var req = requestFromFormInput_(e);
  req.id = e && e.parameters && e.parameters.id ? e.parameters.id : '';

  var vars = gmailVarsFromEvent_(e);
  var template = req.bodyTemplate || '';
  var rendered = template ? renderTemplate_(template, vars) : '';

  var previewText = buildPreviewText_(rendered, vars._error);

  return CardService.newActionResponseBuilder()
    .setNavigation(
      CardService.newNavigation().updateCard(
        requestFormCard(req, { previewBody: previewText })
      )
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

// ===== 5. Template helpers =====

function requestFromFormInput_(e) {
  var form = (e && e.formInput) || {};
  return {
    name: (form.name && String(form.name)) || '',
    method: (form.method && String(form.method)) || 'POST',
    endpoint: (form.endpoint && String(form.endpoint)) || '',
    bodyTemplate: (form.bodyTemplate && String(form.bodyTemplate)) || ''
  };
}

function gmailVarsFromEvent_(e) {
  var vars = {};
  var gmail = e && e.gmail;
  var messageId = gmail && gmail.messageId;
  var threadId = gmail && gmail.threadId;

  vars['gmail.messageId'] = messageId || '';
  vars['gmail.threadId'] = threadId || '';

  if (!messageId) {
    vars._error = '현재 컨텍스트에서 Gmail messageId를 찾지 못했습니다.';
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
  } catch (err) {
    vars._error = '메일 내용을 불러오지 못했습니다: ' + String(err && err.message ? err.message : err);
  }

  return vars;
}

function makeSnippet_(plainBody) {
  var s = String(plainBody || '');
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length <= 200) return s;
  return s.slice(0, 200) + '…';
}

function renderTemplate_(template, vars) {
  return String(template).replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, function (_, key) {
    if (Object.prototype.hasOwnProperty.call(vars, key)) return String(vars[key]);
    return '';
  });
}

function buildPreviewText_(rendered, errorMessage) {
  if (errorMessage) return '[주의] ' + errorMessage + '\n\n' + truncate_(rendered, 2000);
  if (!rendered) return '(결과가 비어있습니다) 템플릿이 비어있거나, 치환 결과가 빈 문자열입니다.';
  return truncate_(rendered, 4000);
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
    return Utilities.formatDate(new Date(date), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ssXXX");
  } catch (e) {
    return String(date);
  }
}

// ===== 6. Data stubs =====

function loadRequestStubs() {
  return [
    {
      id: 'req1',
      name: 'Create Order',
      method: 'POST',
      endpoint: '/orders',
      bodyTemplate: '{"subject":"{{gmail.subject}}","from":"{{gmail.from}}"}'
    }
  ];
}

function loadRequestById(id) {
  return loadRequestStubs().filter(function (r) {
    return r.id === id;
  })[0];
}
