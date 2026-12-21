import type { AppSettings, FeedbackCategory, QuestionFeedbackRecord } from './types';

export const FEEDBACK_SHEET_ID = '1IHNZHED_4geziQcpeaAK55_z-TOJDfjj-K2m1WNjzH8';
export const FEEDBACK_SHEET_URL = `https://docs.google.com/spreadsheets/d/${FEEDBACK_SHEET_ID}/edit`;

// Default public Web App Apps Script endpoint for Feedback Soal Aplikasi UKNPDPD
const BUILTIN_FEEDBACK_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbxoCLUA-DL4vrsfJHsBpEpzL7OSSdAeEB3X7dDQSJKA3C4DuzsnTT9Agh3c-ClibBgGfQ/exec';

export const DEFAULT_FEEDBACK_WEBHOOK_URL = (
  import.meta.env.VITE_FEEDBACK_WEBHOOK_URL || BUILTIN_FEEDBACK_WEBHOOK_URL
).trim();

export interface FeedbackCategoryMeta {
  id: FeedbackCategory;
  label: string;
  shortTag: string;
  placeholder: string;
}

export const FEEDBACK_CATEGORIES: FeedbackCategoryMeta[] = [
  {
    id: 'kunci_salah',
    label: 'Kunci jawaban salah / meragukan',
    shortTag: 'Kunci Jawaban',
    placeholder: 'Contoh: Sesuai guideline terbaru pasien syok anafilaksis lini pertamanya epinefrin IM...',
  },
  {
    id: 'pembahasan_kurang',
    label: 'Pembahasan kurang jelas / tidak ilmiah',
    shortTag: 'Pembahasan Kurang Jelas',
    placeholder: 'Jelaskan bagian patofisiologi, dosis, atau alasan opsi lain yang perlu diperbaiki...',
  },
  {
    id: 'materi_tidak_cocok',
    label: 'Klasifikasi / subtopik materi tidak cocok',
    shortTag: 'Materi/Klasifikasi Salah Taut',
    placeholder: 'Contoh: Soal ini seharusnya masuk topik Hipertensi Urgensi, bukan Kardiologi...',
  },
  {
    id: 'video_tidak_relevan',
    label: 'Video tidak relevan',
    shortTag: 'Video Tidak Relevan',
    placeholder: 'Contoh: Video yang tertaut membahas topik berbeda / timestamp kurang tepat...',
  },
  {
    id: 'gambar_bermasalah',
    label: 'Gambar kosong/salah',
    shortTag: 'Gambar Kosong/Salah',
    placeholder: 'Contoh: Gambar soal/pembahasan tampak hitam, kosong, atau tidak sesuai kasus...',
  },
  {
    id: 'kunci_inferensi',
    label: 'Kunci inferensi meragukan',
    shortTag: 'Kunci Inferensi',
    placeholder: 'Jelaskan mengapa kunci hasil inferensi perlu dicek ulang berdasarkan guideline...',
  },
  {
    id: 'soal_media',
    label: 'Teks soal typo / opsi atau gambar bermasalah',
    shortTag: 'Teks/Opsi/Gambar Soal',
    placeholder: 'Sebutkan bagian teks soal, opsi jawaban, atau gambar yang terpotong/keliru...',
  },
  {
    id: 'lainnya',
    label: 'Saran / masukan lainnya',
    shortTag: 'Lainnya',
    placeholder: 'Tulis masukan untuk penyempurnaan pembahasan atau materi soal ini...',
  },
];

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// Google Apps Script Web App untuk menerima Feedback Pembahasan Soal
// Target Spreadsheet: Feedback Soal Aplikasi UKNPDPD
// Sheet ID: 1IHNZHED_4geziQcpeaAK55_z-TOJDfjj-K2m1WNjzH8

var SPREADSHEET_ID = '1IHNZHED_4geziQcpeaAK55_z-TOJDfjj-K2m1WNjzH8';
var EXPECTED_HEADERS = ['Waktu', 'Kode Soal', 'feedback', 'Sudah tertangani gemini'];

function sanitizeCellText_(val) {
  var s = String(val == null ? '' : val).trim();
  if (/^[=+\\-@]/.test(s)) {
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
}`;

export function getCategoryMeta(cat: FeedbackCategory): FeedbackCategoryMeta {
  return FEEDBACK_CATEGORIES.find((c) => c.id === cat) || FEEDBACK_CATEGORIES[FEEDBACK_CATEGORIES.length - 1];
}

export function formatWaktuWIB(date = new Date()): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second} WIB`;
  } catch {
    return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
  }
}

function neutralizeFormulaPrefix(text: string): string {
  const trimmed = text.trim();
  return /^[=+\-@]/.test(trimmed) ? `'${trimmed}` : trimmed;
}

export function buildFormattedFeedback(params: {
  category: FeedbackCategory;
  suggestedAnswer?: string;
  guidelineRef?: string;
  currentAnswer: string;
  answerVerified: boolean;
  message: string;
  specialty: string;
  studySubtopicId?: string;
  sourceFile: string;
  qNum?: number | null;
  userName?: string;
}): string {
  const meta = getCategoryMeta(params.category);
  const cleanMsg = params.message.replace(/\s+/g, ' ').trim();
  const cleanGuideline = (params.guidelineRef || '').replace(/\s+/g, ' ').trim();
  const keyInfo = params.answerVerified
    ? `Kunci saat ini: ${params.currentAnswer || '-'}`
    : 'Belum ada kunci resmi';
  const suggestion =
    params.category === 'kunci_salah' && params.suggestedAnswer
      ? `Saran kunci: ${params.suggestedAnswer}`
      : '';
  const guidelinePart = cleanGuideline ? `Referensi/Guideline: ${cleanGuideline}` : '';

  const contextParts = [
    `[${meta.shortTag}]`,
    keyInfo,
    suggestion,
    `Catatan: ${cleanMsg}`,
    guidelinePart,
  ].filter(Boolean);

  const metaParts = [
    `Stase: ${params.specialty}`,
    params.studySubtopicId ? `Subtopik: ${params.studySubtopicId}` : '',
    params.sourceFile
      ? `Sumber: ${params.sourceFile}${params.qNum ? ` #${params.qNum}` : ''}`
      : '',
    params.userName ? `Pengirim: ${params.userName}` : '',
  ].filter(Boolean);

  return neutralizeFormulaPrefix(`${contextParts.join(' | ')} (${metaParts.join(' • ')})`);
}

export function createFeedbackRecord(params: {
  questionId: string;
  specialty: string;
  sourceFile: string;
  qNum?: number | null;
  currentAnswer: string;
  answerVerified: boolean;
  studySubtopicId?: string;
  category: FeedbackCategory;
  suggestedAnswer?: string;
  guidelineRef?: string;
  message: string;
  userName?: string;
}): QuestionFeedbackRecord {
  const now = new Date();
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const cleanMessage = params.message.trim();
  const cleanGuideline = (params.guidelineRef || '').trim() || undefined;
  const formattedFeedback = buildFormattedFeedback({
    category: params.category,
    suggestedAnswer: params.suggestedAnswer,
    guidelineRef: cleanGuideline,
    currentAnswer: params.currentAnswer,
    answerVerified: params.answerVerified,
    message: cleanMessage,
    specialty: params.specialty,
    studySubtopicId: params.studySubtopicId,
    sourceFile: params.sourceFile,
    qNum: params.qNum,
    userName: params.userName,
  });

  return {
    id: `FB-${now.getTime().toString(36).toUpperCase()}-${rand}`,
    waktu: formatWaktuWIB(now),
    createdAt: now.toISOString(),
    questionId: params.questionId,
    specialty: params.specialty,
    sourceFile: params.sourceFile,
    currentAnswer: params.answerVerified ? params.currentAnswer : 'Belum ada kunci',
    category: params.category,
    suggestedAnswer: params.category === 'kunci_salah' ? params.suggestedAnswer : undefined,
    guidelineRef: cleanGuideline,
    message: cleanMessage,
    formattedFeedback,
    status: 'pending',
  };
}

export function resolveFeedbackWebhookUrl(settings?: Pick<AppSettings, 'feedbackWebhookUrl'>): string {
  const saved = (settings?.feedbackWebhookUrl || '').trim();
  return saved || DEFAULT_FEEDBACK_WEBHOOK_URL;
}

export function validateFeedbackWebhookUrl(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
  warning?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Format URL tidak valid. Pastikan diawali dengan https://',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalized: trimmed,
      error: 'URL Webhook Google Apps Script wajib menggunakan HTTPS.',
    };
  }

  if (parsed.hostname.includes('docs.google.com') && parsed.pathname.includes('/spreadsheets/')) {
    return {
      valid: false,
      normalized: trimmed,
      error:
        'Itu tautan Google Sheets, bukan URL Web App. Deploy Google Apps Script di Sheet tersebut (Akses: Anyone) lalu tempel URL yang berakhiran /exec.',
    };
  }

  if (parsed.hostname.includes('script.google.com') && parsed.pathname.endsWith('/dev')) {
    return {
      valid: true,
      normalized: trimmed,
      warning:
        'URL ini berakhiran /dev (mode uji). Gunakan URL deployment yang berakhiran /exec agar bisa menerima feedback dari semua perangkat.',
    };
  }

  return { valid: true, normalized: trimmed };
}

export async function sendFeedbackToSheet(
  record: QuestionFeedbackRecord,
  webhookUrl: string
): Promise<{ ok: boolean; row?: number; error?: string }> {
  const check = validateFeedbackWebhookUrl(webhookUrl);
  if (!check.valid || !check.normalized) {
    return {
      ok: false,
      error: check.error || 'URL Web App Google Apps Script belum diatur.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(check.normalized, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      redirect: 'follow',
      body: JSON.stringify({
        id: record.id,
        waktu: record.waktu,
        kodeSoal: record.questionId,
        feedback: record.formattedFeedback,
      }),
      signal: controller.signal,
    });

    const text = await res.text();
    if (/^\s*(<!doctype|<html)/i.test(text) || /accounts\.google\.com/i.test(text)) {
      return {
        ok: false,
        error:
          'Google Apps Script meminta login. Ubah pengaturan Deploy -> Who has access menjadi "Anyone" (Siapa saja).',
      };
    }

    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }

    try {
      const json = JSON.parse(text) as { ok?: boolean; row?: number; error?: string };
      if (json && json.ok === true) {
        return { ok: true, row: typeof json.row === 'number' ? json.row : undefined };
      }
      return {
        ok: false,
        error: json?.error || 'Respons Apps Script tidak menandakan sukses.',
      };
    } catch {
      return {
        ok: false,
        error: 'Respons server bukan JSON yang valid. Pastikan menggunakan kode Apps Script v1.11.',
      };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Koneksi ke Google Sheets timeout (12 detik).' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi endpoint Google Sheets.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testFeedbackWebhook(
  webhookUrl: string
): Promise<{ ok: boolean; message: string }> {
  const check = validateFeedbackWebhookUrl(webhookUrl);
  if (!check.valid || !check.normalized) {
    return {
      ok: false,
      message: check.error || 'Masukkan URL Web App Apps Script (/exec) terlebih dahulu.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(check.normalized, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });
    const text = await res.text();
    if (/^\s*(<!doctype|<html)/i.test(text) || /accounts\.google\.com/i.test(text)) {
      return {
        ok: false,
        message:
          'Endpoint mengarah ke halaman login Google. Pastikan Deploy Web App menggunakan akses "Anyone" (Siapa saja).',
      };
    }
    if (!res.ok) {
      return { ok: false, message: `Server mengembalikan status HTTP ${res.status}.` };
    }
    try {
      const json = JSON.parse(text) as {
        ok?: boolean;
        service?: string;
        sheetName?: string;
        rows?: number;
        error?: string;
      };
      if (json.ok && json.service === 'studypro-feedback') {
        const extra = json.sheetName
          ? ` (Sheet: "${json.sheetName}", ${json.rows ?? 1} baris)`
          : '';
        return { ok: true, message: `Terhubung ke Google Sheets!${extra}` };
      }
      return {
        ok: false,
        message: json.error || 'Endpoint merespons, tetapi bukan layanan studypro-feedback.',
      };
    } catch {
      return {
        ok: false,
        message: 'Respons tidak valid JSON. Pastikan URL adalah /exec dari skrip feedback.',
      };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, message: 'Tes koneksi timeout (10 detik).' };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi server Apps Script.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function formatFeedbackTSV(records: QuestionFeedbackRecord[]): string {
  const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim();
  const rows = records.map(
    (r) => `${clean(r.waktu)}\t${clean(r.questionId)}\t${clean(r.formattedFeedback)}\tBelum`
  );
  return rows.join('\n');
}
