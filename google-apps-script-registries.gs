const GITHUB_OWNER = 'Rammanius';
const GITHUB_REPO = 'Ex';
const GITHUB_BRANCH = 'main';
const GITHUB_FILE_PATH = 'data/registries.json';

const PARTICIPANT_STATUSES = ['Действует', 'Приостановлен', 'Отменен', 'На одобрении'];
const CERT_STATUSES = ['Действует', 'Приостановлен', 'Отменен', 'Архивный'];
const OC_DIRECTIONS = ['Продукция', 'Работы/Услуги', 'СМК'];

const REGISTRIES = [
  {
    key: 'certification-bodies',
    sheetName: 'Органы по сертификации',
    headers: ['Регистрационный номер', 'Статус', 'Наименование органа', 'Направление деятельности', 'Контактная информация ОС'],
    fields: ['regNumber', 'status', 'name', 'direction', 'contacts'],
    statuses: PARTICIPANT_STATUSES,
    directions: OC_DIRECTIONS
  },
  {
    key: 'labs',
    sheetName: 'Испытательные лаборатории',
    headers: ['Регистрационный номер', 'Статус', 'Наименование ИЛ', 'Область деятельности', 'Контактная информация ИЛ'],
    fields: ['regNumber', 'status', 'name', 'scope', 'contacts'],
    statuses: PARTICIPANT_STATUSES
  },
  {
    key: 'training-centers',
    sheetName: 'Учебные центры',
    headers: ['Регистрационный номер', 'Статус', 'Наименование УЦ', 'Область деятельности', 'Срок действия аттестации', 'Контактная информация УЦ'],
    fields: ['regNumber', 'status', 'name', 'scope', 'validUntil', 'contacts'],
    statuses: PARTICIPANT_STATUSES
  },
  {
    key: 'product-certificates',
    sheetName: 'Сертификаты продукции',
    headers: ['Номер сертификата', 'Статус', 'Заявитель', 'Изготовитель продукции', 'Продукция', 'Дата выдачи', 'Дата окончания'],
    fields: ['certNumber', 'status', 'applicant', 'manufacturer', 'product', 'issueDate', 'expiryDate'],
    statuses: CERT_STATUSES
  },
  {
    key: 'qms-certificates',
    sheetName: 'Сертификаты СМК',
    headers: ['Номер сертификата', 'Статус', 'Организация', 'Область сертификации СМК', 'Дата выдачи', 'Дата окончания'],
    fields: ['certNumber', 'status', 'organization', 'scope', 'issueDate', 'expiryDate'],
    statuses: CERT_STATUSES
  },
  {
    key: 'service-certificates',
    sheetName: 'Сертификаты работ и услуг',
    headers: ['Номер сертификата', 'Статус', 'Организация', 'Подтвержденные работы / услуги', 'Дата выдачи', 'Дата окончания'],
    fields: ['certNumber', 'status', 'organization', 'services', 'issueDate', 'expiryDate'],
    statuses: CERT_STATUSES
  }
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Реестры Ex')
    .addItem('Опубликовать на сайт', 'publishRegistries')
    .addSeparator()
    .addItem('1. Создать вкладки реестров', 'setupSheets')
    .addItem('2. Задать GitHub токен', 'setGithubToken')
    .addToUi();
}

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  REGISTRIES.forEach(function (cfg) {
    let sheet = ss.getSheetByName(cfg.sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(cfg.sheetName);
    }

    const headerRange = sheet.getRange(1, 1, 1, cfg.headers.length);
    const current = headerRange.getValues()[0];
    const hasHeaders = current.some(function (cell) {
      return String(cell || '').trim() !== '';
    });

    if (!hasHeaders) {
      headerRange.setValues([cfg.headers]);
    }

    headerRange
      .setFontWeight('bold')
      .setBackground('#18222d')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);

    const statusCol = cfg.fields.indexOf('status') + 1;
    if (statusCol > 0 && cfg.statuses) {
      const rule = SpreadsheetApp.newDataValidation()
        .requireValueInList(cfg.statuses, true)
        .setAllowInvalid(false)
        .build();
      sheet.getRange(2, statusCol, 999, 1).setDataValidation(rule);
    }

    const dirCol = cfg.fields.indexOf('direction') + 1;
    if (dirCol > 0 && cfg.directions) {
      // Allow multiple comma-separated values (e.g. "Продукция, СМК") with a warning instead of hard block.
      const dirRule = SpreadsheetApp.newDataValidation()
        .requireValueInList(cfg.directions, true)
        .setAllowInvalid(true)
        .build();
      sheet.getRange(2, dirCol, 999, 1).setDataValidation(dirRule);
    }

    for (let c = 1; c <= cfg.headers.length; c++) {
      sheet.setColumnWidth(c, c === 2 ? 150 : 220);
    }
  });

  SpreadsheetApp.getUi().alert('Готово: все 6 вкладок реестров созданы и настроены.');
}

function setGithubToken() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt(
    'GitHub токен',
    'Вставьте Fine-grained Personal Access Token с правом Contents: Read and write для репозитория ' + GITHUB_OWNER + '/' + GITHUB_REPO + ':',
    ui.ButtonSet.OK_CANCEL
  );

  if (response.getSelectedButton() !== ui.Button.OK) return;

  const token = response.getResponseText().trim();
  if (!token) {
    ui.alert('Токен пустой — ничего не сохранено.');
    return;
  }

  PropertiesService.getScriptProperties().setProperty('GITHUB_TOKEN', token);
  ui.alert('Токен сохранён. Теперь можно нажать «Опубликовать на сайт».');
}

function publishRegistries() {
  const ui = SpreadsheetApp.getUi();
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) {
    ui.alert('Сначала задайте токен: меню «Реестры Ex» → «2. Задать GitHub токен».');
    return;
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const payload = { updatedAt: new Date().toISOString() };
  const summary = [];

  REGISTRIES.forEach(function (cfg) {
    const sheet = ss.getSheetByName(cfg.sheetName);
    const items = [];

    if (sheet && sheet.getLastRow() > 1) {
      const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, cfg.fields.length).getDisplayValues();
      rows.forEach(function (row) {
        const hasData = row.some(function (cell) {
          return String(cell || '').trim() !== '';
        });
        if (!hasData) return;

        const item = {};
        cfg.fields.forEach(function (field, idx) {
          item[field] = String(row[idx] || '').trim();
        });
        items.push(item);
      });
    }

    payload[cfg.key] = items;
    summary.push(cfg.sheetName + ': ' + items.length);
  });

  const json = JSON.stringify(payload, null, 2) + '\n';
  const apiUrl = 'https://api.github.com/repos/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/contents/' + GITHUB_FILE_PATH;
  const headers = {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  const getRes = UrlFetchApp.fetch(apiUrl + '?ref=' + encodeURIComponent(GITHUB_BRANCH), {
    method: 'get',
    headers: headers,
    muteHttpExceptions: true
  });

  const getCode = getRes.getResponseCode();
  let sha = null;
  if (getCode === 200) {
    sha = JSON.parse(getRes.getContentText()).sha;
  } else if (getCode !== 404) {
    throw new Error('Ошибка чтения GitHub (' + getCode + '): ' + getRes.getContentText());
  }

  const body = {
    message: 'Update registries from Google Sheets',
    branch: GITHUB_BRANCH,
    content: Utilities.base64Encode(Utilities.newBlob(json, 'application/json', 'registries.json').getBytes())
  };
  if (sha) body.sha = sha;

  const putRes = UrlFetchApp.fetch(apiUrl, {
    method: 'put',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });

  const putCode = putRes.getResponseCode();
  if (putCode !== 200 && putCode !== 201) {
    throw new Error('Ошибка публикации в GitHub (' + putCode + '): ' + putRes.getContentText());
  }

  ui.alert('Опубликовано на сайт (обновится за ~30–60 сек):\n\n' + summary.join('\n'));
}
