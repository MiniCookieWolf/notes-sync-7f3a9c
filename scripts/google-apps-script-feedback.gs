// Google Apps Script Web App untuk menerima Feedback Pembahasan Soal
// Target Spreadsheet: Feedback Soal Aplikasi UKNPDPD
// Sheet ID: 1IHNZHED_4geziQcpeaAK55_z-TOJDfjj-K2m1WNjzH8

var SPREADSHEET_ID = '1IHNZHED_4geziQcpeaAK55_z-TOJDfjj-K2m1WNjzH8';
var EXPECTED_HEADERS = ['Waktu', 'Kode Soal', 'feedback', 'Sudah tertangani gemini'];

function sanitizeCellText_(val) {
  var s = String(val == null ? '' : val).trim();
  if (/^[=+\-@]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getTargetSheet_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheet = ss.getSheets()[0];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(EXPECTED_HEADERS);
  } else {
    var firstRow = sheet.getRange(1, 1, 1, 4).getValues()[0];
    var isEmptyHeader = firstRow.every(function (v) { return String(v || '').trim() === ''; });
    if (isEmptyHeader) {
      sheet.getRange(1, 1, 1, 4).setValues([EXPECTED_HEADERS]);
    }
  }
  return sheet;
}

function doGet() {
  try {
    var sheet = getTargetSheet_();
    return jsonOut_({
      ok: true,
      service: 'studypro-feedback',
      sheetName: sheet.getName(),
      rows: sheet.getLastRow(),
    });
  } catch (err) {
    return jsonOut_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var payload = {};
    if (e && e.postData && e.postData.contents) {
      try {
        payload = JSON.parse(e.postData.contents);
      } catch (_parseErr) {
        payload = e.parameter || {};
      }
    } else if (e && e.parameter) {
      payload = e.parameter;
    }

    var kodeSoal = sanitizeCellText_(payload.kodeSoal || payload.questionId || '');
    var feedback = sanitizeCellText_(payload.feedback || payload.formattedFeedback || payload.message || '');
    if (!kodeSoal || !feedback) {
      return jsonOut_({ ok: false, error: 'Field kodeSoal dan feedback wajib diisi.' });
    }

    var waktu = sanitizeCellText_(
      payload.waktu || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss') + ' WIB'
    );

    var sheet = getTargetSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      var checkCount = Math.min(40, lastRow - 1);
      var startRow = lastRow - checkCount + 1;
      var recent = sheet.getRange(startRow, 1, checkCount, 4).getValues();
      for (var i = 0; i < recent.length; i++) {
        if (String(recent[i][1]).trim() === kodeSoal && String(recent[i][2]).trim() === feedback) {
          return jsonOut_({ ok: true, row: startRow + i, duplicate: true });
        }
      }
    }

    sheet.appendRow([waktu, kodeSoal, feedback, 'Belum']);
    var newRow = sheet.getLastRow();
    return jsonOut_({ ok: true, row: newRow });
  } catch (err) {
    return jsonOut_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (_relErr) {
      // ignore unlock errors
    }
  }
}
