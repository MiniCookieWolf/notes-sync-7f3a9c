import type {
  ClassificationCard,
  Question,
  QuestionFocus,
  StudySubtopic,
  TopicDetail,
} from './types';

export interface MindflowClassificationPreview {
  card: ClassificationCard;
  matchedBullets: string[];
  otherBulletCount: number;
}

export type WrongOptionSourceLabel =
  | 'Pembahasan Resmi'
  | 'Konsep Pembeda'
  | 'Tabel Klasifikasi'
  | 'Kontras Kasus';

export interface MindflowWrongOption {
  letter: string;
  text: string;
  rationale: string;
  sourceLabel: WrongOptionSourceLabel;
  isChosen: boolean;
}

export interface MindflowWhyAnswer {
  answerKey: string;
  answerText: string;
  focusKey: QuestionFocus;
  focusLabel: string;
  strategyTip: string;
  source: 'official' | 'option' | 'classification' | 'subtopic' | 'peer' | 'transcript' | 'fallback';
  sourceLabel: string;
  clues: string[];
  hasQuestionImage: boolean;
  theoryConcepts: MindflowClassificationPreview[];
  subtopicId?: string;
  subtopicTitle?: string;
  subtopicSkdi?: string;
  subtopicSummary?: string;
  theoryPoint?: string;
  pathophysiology?: string;
  diagnostics: string[];
  management: string[];
  conclusionText: string;
  extraNote?: string;
  isOfficialMultiLine: boolean;
}

export interface MindflowWhyOthersWrong {
  chosenWrong?: MindflowWrongOption;
  wrongOptions: MindflowWrongOption[];
  pitfalls: string[];
  keyPearls: string[];
}

export interface QuestionMindflow {
  whyAnswer: MindflowWhyAnswer;
  whyOthersWrong: MindflowWhyOthersWrong;
}

const FOCUS_META: Record<QuestionFocus, { label: string; tip: string }> = {
  diagnosis: {
    label: 'Menentukan Diagnosis',
    tip: 'Kunci profil usia/keluhan utama, temukan tanda patognomonik atau hasil lab spesifik, lalu cocokkan dengan kriteria diagnosis kerja SKDI.',
  },
  terapi: {
    label: 'Menentukan Tatalaksana',
    tip: 'Tetapkan diagnosis kerjanya dulu dari petunjuk kunci, cek kegawatan/ABCDE atau kontraindikasi (kehamilan, anak, komorbid), baru pilih lini pertama.',
  },
  pemeriksaan: {
    label: 'Pemeriksaan Penunjang',
    tip: 'Bedakan antara pemeriksaan awal/penapisan CITO di IGD vs pemeriksaan baku emas (gold standard) untuk konfirmasi diagnosis.',
  },
  patofisiologi: {
    label: 'Etiologi & Patofisiologi',
    tip: 'Hubungkan gejala khas skenario dengan agen kuman penyebab, jalur mekanisme penyakit, atau letak lesi anatomis/saraf yang terganggu.',
  },
  klasifikasi: {
    label: 'Klasifikasi & Derajat',
    tip: 'Cocokkan parameter angka, durasi, luas, atau temuan pemeriksaan spesifik di soal langsung terhadap tabel derajat/stadium/skor baku.',
  },
  pencegahan: {
    label: 'Pencegahan & Promosi Kesehatan',
    tip: 'Identifikasi fase sasaran intervensi: masih sehat (Primer), deteksi dini/skrining asimtomatik (Sekunder), atau mencegah cacat/rehabilitasi (Tersier).',
  },
  epidemiologi: {
    label: 'Biostatistik & Epidemiologi',
    tip: 'Cek arah waktu & desain studi, skala variabel + normalitas data, atau orientasi sel Gold Standard vs Uji pada tabel 2×2 sebelum menghitung.',
  },
  etika: {
    label: 'Bioetik & Medikolegal',
    tip: 'Evaluasi status kegawatan nyawa dan kompetensi pasien untuk prinsip prima facie, atau cek syarat hukum VeR (SPV penyidik), rekam medis, dan KUHP.',
  },
};

function tokenize(text: string): Set<string> {
  const tokens = (text || '').toLowerCase().match(/[a-z0-9]{4,}/g) || [];
  return new Set(tokens.filter((t) => !/^\d+$/.test(t)));
}

function overlapScore(a: Set<string>, bText: string): number {
  if (a.size === 0 || !bText) return 0;
  const b = tokenize(bText);
  let hits = 0;
  for (const tok of a) {
    if (b.has(tok)) hits += 1;
  }
  return hits;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanOptionPhrase(text: string): string {
  return (text || '')
    .trim()
    .replace(/^[A-E]\.\s*/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^(?:pemberian|pemeriksaan|tindakan|tatalaksana|terapi|diagnosis|pasien)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function trimSnippet(txt: string, limit = 205): string {
  const clean = (txt || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit - 3);
  const sep = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf(';'), cut.lastIndexOf(' '));
  return (sep > limit / 2 ? cut.slice(0, sep) : cut).replace(/[\s,;:-]+$/, '') + '...';
}

function selectMatchedBullets(
  card: ClassificationCard,
  targetBlob: string,
  answerText: string
): string[] {
  const targetTokens = tokenize(targetBlob);
  const ansLow = cleanOptionPhrase(answerText);
  const scored = card.bullets.map((b, idx) => {
    let score = overlapScore(targetTokens, b);
    if (ansLow.length >= 4 && b.toLowerCase().includes(ansLow)) score += 8;
    return { b, idx, score };
  });
  scored.sort((x, y) => y.score - x.score || x.idx - y.idx);
  const positive = scored.filter((x) => x.score > 0).slice(0, 2).map((x) => x.b);
  if (positive.length > 0) return positive;
  return card.bullets.slice(0, 1);
}

function selectBestSubtopicPoint(
  subtopic: StudySubtopic | null,
  focusKey: QuestionFocus,
  ansText: string,
  clues: string[],
  stem: string
): string | undefined {
  if (!subtopic) return undefined;
  type PoolItem = { text: string; kind: 'management' | 'diagnostics' | 'keyClue' | 'patho' | 'summary' };
  const pool: PoolItem[] = [];
  for (const m of subtopic.management || []) pool.push({ text: m, kind: 'management' });
  for (const d of subtopic.diagnostics || []) pool.push({ text: d, kind: 'diagnostics' });
  for (const k of subtopic.keyClues || []) pool.push({ text: k, kind: 'keyClue' });
  if (subtopic.pathophysiology) pool.push({ text: subtopic.pathophysiology, kind: 'patho' });
  if (subtopic.summary) pool.push({ text: subtopic.summary, kind: 'summary' });
  if (pool.length === 0) return undefined;

  const ansClean = cleanOptionPhrase(ansText);
  const ansTokens = tokenize(ansText);
  const clueTokens = tokenize(`${clues.join(' ')} ${stem}`);
  const ansRx = ansClean.length >= 4 ? new RegExp(`\\b${escapeRegex(ansClean)}\\b`, 'i') : null;

  let bestText = pool[0].text;
  let bestScore = -1;

  for (const item of pool) {
    const low = item.text.toLowerCase();
    let score = 0;
    if (ansRx && ansRx.test(low)) score += 10;
    else if (ansClean.length >= 4 && low.includes(ansClean)) score += 7;
    const ansOverlap = overlapScore(ansTokens, item.text);
    score += ansOverlap * 4;
    score += Math.min(overlapScore(clueTokens, item.text), 4);
    if (ansOverlap > 0 || score >= 7) {
      if (focusKey === 'terapi' && item.kind === 'management') score += 2;
      else if (focusKey === 'pemeriksaan' && item.kind === 'diagnostics') score += 2;
      else if (focusKey === 'patofisiologi' && item.kind === 'patho') score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestText = item.text;
    }
  }

  return bestScore >= 2 ? bestText : subtopic.summary || bestText;
}

function deriveFallbackClues(q: Question): string[] {
  const out: string[] = [];
  const s = q.stem || '';
  const od = s.match(/\b(?:mata\s+kanan|OD)\b[^.;\n]{0,50}?\b([SC]\s*[+-]\s*\d+(?:[.,]\d+)?(?:\s*D)?)\b/i);
  if (od) out.push(`OD ${od[1].trim()}`);
  const os = s.match(/\b(?:mata\s+kiri|OS)\b[^.;\n]{0,50}?\b([SC]\s*[+-]\s*\d+(?:[.,]\d+)?(?:\s*D)?)\b/i);
  if (os) out.push(`OS ${os[1].trim()}`);
  const td = s.match(/\bTD\s*[:=]?\s*(\d{2,3}\s*\/\s*\d{2,3})/i);
  if (td) out.push(`TD ${td[1].replace(/\s+/g, '')} mmHg`);
  const t = s.match(/\bsuhu\s*[:=]?\s*((?:3[4-9]|4[0-3])(?:[.,]\d+)?)/i);
  if (t) out.push(`Suhu ${t[1]} °C`);
  for (const kw of q.keywords || []) {
    if (out.length >= 6) break;
    if (kw && kw.length >= 4 && s.toLowerCase().includes(kw.toLowerCase())) {
      out.push(kw);
    }
  }
  return out;
}

function findClientClassificationContrast(
  optText: string,
  ansText: string,
  theoryConcepts: MindflowClassificationPreview[]
): { rationale: string; sourceLabel: 'Tabel Klasifikasi' } | null {
  const optClean = cleanOptionPhrase(optText);
  if (optClean.length < 5) return null;
  const optRx = new RegExp(`\\b${escapeRegex(optClean)}\\b`, 'i');
  const ansClean = cleanOptionPhrase(ansText);
  const ansRx = ansClean.length >= 5 ? new RegExp(`\\b${escapeRegex(ansClean)}\\b`, 'i') : null;

  for (const preview of theoryConcepts) {
    for (const bullet of preview.card.bullets) {
      const sents = bullet
        .split(/(?<!\d)[.;!?](?!\d)\s+|\s*\|\s*|\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 20);
      for (const sent of sents) {
        const mOpt = optRx.exec(sent);
        if (!mOpt) continue;
        if (ansRx && ansRx.test(sent)) continue;
        return {
          rationale: `Kurang sesuai (${preview.card.heading}): ${trimSnippet(sent, 200)}`,
          sourceLabel: 'Tabel Klasifikasi',
        };
      }
    }
  }
  return null;
}

export function buildQuestionMindflow(
  q: Question,
  chosen: string | null,
  classificationsMap: Record<string, ClassificationCard>,
  studySubtopic: StudySubtopic | null,
  topic?: TopicDetail | null
): QuestionMindflow {
  const focusKey: QuestionFocus = q.questionFocus || 'diagnosis';
  const fMeta = FOCUS_META[focusKey] || FOCUS_META.diagnosis;
  const clues = q.clinicalClues && q.clinicalClues.length > 0 ? q.clinicalClues : deriveFallbackClues(q);

  const ansKey = q.answer || '';
  const ansText = (ansKey && q.options?.[ansKey]) || '';
  const targetBlob = `${ansText} ${clues.join(' ')} ${q.rationale || ''} ${(q.keywords || []).join(' ')}`;

  const seenCardIds = new Set<string>();
  const theoryConcepts: MindflowClassificationPreview[] = [];

  for (const cid of q.classificationIds || []) {
    const card = classificationsMap[cid];
    if (card && !seenCardIds.has(card.id)) {
      seenCardIds.add(card.id);
      const matchedBullets = selectMatchedBullets(card, targetBlob, ansText);
      theoryConcepts.push({
        card,
        matchedBullets,
        otherBulletCount: Math.max(0, card.bullets.length - matchedBullets.length),
      });
    }
  }

  // Fallback match by exact heading inside materiSections if classificationIds absent
  if (theoryConcepts.length === 0 && q.materiSections?.length) {
    const allCards = Object.values(classificationsMap);
    for (const sec of q.materiSections) {
      const hLow = sec.heading.toLowerCase();
      const card = allCards.find((c) => c.heading.toLowerCase() === hLow);
      if (card && !seenCardIds.has(card.id)) {
        seenCardIds.add(card.id);
        const matchedBullets = selectMatchedBullets(card, targetBlob, ansText);
        theoryConcepts.push({
          card,
          matchedBullets,
          otherBulletCount: Math.max(0, card.bullets.length - matchedBullets.length),
        });
      }
    }
  }

  const theoryPoint = selectBestSubtopicPoint(studySubtopic, focusKey, ansText, clues, q.stem || '');
  const subtopicSummary = studySubtopic?.summary || q.materiSummary || undefined;

  // Step 3 conclusion: why is the answer right?
  const officialRat = (q.rationale || '').trim();
  const ansOptRat = (ansKey && q.optionRationales?.[ansKey]?.trim()) || '';
  const enrichedReasoning = (q.answerReasoning || '').trim();

  let conclusionText = '';
  let extraNote: string | undefined;
  let conclusionSource: MindflowWhyAnswer['source'] = 'fallback';
  let sourceLabel = 'Ringkasan Pembahasan';
  let isOfficialMultiLine = false;

  if (officialRat.length >= 35) {
    conclusionText = officialRat;
    conclusionSource = 'official';
    sourceLabel = 'Pembahasan Utama';
    isOfficialMultiLine = true;
    if (ansOptRat.length >= 20 && !officialRat.toLowerCase().includes(ansOptRat.slice(0, 28).toLowerCase())) {
      extraNote = ansOptRat;
    }
  } else if (ansOptRat.length >= 25) {
    conclusionText = ansOptRat;
    conclusionSource = 'option';
    sourceLabel = `Rasional Opsi ${ansKey}`;
  } else if (enrichedReasoning.length >= 20) {
    conclusionText = enrichedReasoning;
    conclusionSource = q.reasoningSource || 'subtopic';
    sourceLabel =
      conclusionSource === 'classification'
        ? 'Berbasis Klasifikasi Klinis'
        : conclusionSource === 'subtopic'
          ? 'Berbasis Materi High-Yield'
          : conclusionSource === 'peer'
            ? 'Rujukan Konsep Diagnosis'
            : 'Kutipan Kuliah Mediko';
  } else if (theoryConcepts.length > 0 && theoryConcepts[0].matchedBullets.length > 0) {
    const lead = clues.length > 0 ? `Dari kata kunci (${clues.slice(0, 3).join(', ')}), ` : '';
    const suffix = ansText ? ` → Jadi jawabannya ${ansKey} (${ansText}).` : '';
    conclusionText = `${lead}sesuai ${theoryConcepts[0].card.heading}: ${theoryConcepts[0].matchedBullets[0]}${suffix}`;
    conclusionSource = 'classification';
    sourceLabel = 'Klasifikasi Medis';
  } else if (theoryPoint) {
    const lead = clues.length > 0 ? `Dari kata kunci (${clues.slice(0, 3).join(', ')}), ` : '';
    const suffix = ansText ? ` → Jadi jawabannya ${ansKey} (${ansText}).` : '';
    conclusionText = `${lead}selaras dengan konsep ${studySubtopic?.title || 'materi inti'}: ${theoryPoint}${suffix}`;
    conclusionSource = 'subtopic';
    sourceLabel = 'Materi High-Yield';
  } else if (officialRat.length > 0) {
    conclusionText = officialRat;
    conclusionSource = 'official';
    sourceLabel = 'Catatan Jawaban';
    isOfficialMultiLine = true;
  } else if (q.answerVerified) {
    const lead = clues.length > 0 ? `Kata kunci kasus (${clues.slice(0, 3).join(', ')}) mengarah pada ` : 'Kunci terverifikasi adalah ';
    conclusionText = `${lead}${ansKey}${ansText ? ` (${ansText})` : ''}. Cocokkan ciri kunci pada Langkah 1 dengan konsep teori pada Langkah 2.`;
    conclusionSource = 'fallback';
    sourceLabel = 'Verifikasi Kunci';
  } else {
    conclusionText = `Kunci tercatat sebagai ${ansKey}${ansText ? ` (${ansText})` : ''} (belum terverifikasi penuh). Telaah kembali kata kunci di atas dan referensi materi terkait di bawah.`;
    conclusionSource = 'fallback';
    sourceLabel = 'Belum Terverifikasi';
  }

  const whyAnswer: MindflowWhyAnswer = {
    answerKey: ansKey,
    answerText: ansText,
    focusKey,
    focusLabel: fMeta.label,
    strategyTip: fMeta.tip,
    source: conclusionSource,
    sourceLabel,
    clues,
    hasQuestionImage: Boolean(q.image),
    theoryConcepts,
    subtopicId: studySubtopic?.id,
    subtopicTitle: studySubtopic?.title || topic?.title,
    subtopicSkdi: studySubtopic?.skdi || topic?.skdi,
    subtopicSummary,
    theoryPoint,
    pathophysiology: studySubtopic?.pathophysiology,
    diagnostics: studySubtopic?.diagnostics || [],
    management: studySubtopic?.management || [],
    conclusionText,
    extraNote,
    isOfficialMultiLine,
  };

  // Section 2: Explain why EVERY other option (A–E except key) is wrong
  const optionEntries = Object.entries(q.options || {}).sort(([a], [b]) => a.localeCompare(b));
  const wrongOptions: MindflowWrongOption[] = [];
  const topCluesText = clues.slice(0, 3).join(', ');

  for (const [letter, rawOptText] of optionEntries) {
    if (letter === ansKey) continue;
    const optText = (rawOptText || '').trim();
    if (!optText) continue;

    const isChosen = Boolean(chosen && chosen === letter);
    const officialOpt = (q.optionRationales?.[letter] || '').trim();
    const distractorHint = (q.distractorHints?.[letter] || '').trim();

    let rationale = '';
    let optSource: WrongOptionSourceLabel = 'Kontras Kasus';

    if (officialOpt.length >= 10) {
      rationale = officialOpt;
      optSource = 'Pembahasan Resmi';
    } else if (distractorHint.length >= 10) {
      rationale = distractorHint;
      optSource = 'Konsep Pembeda';
    } else {
      const clsContrast = findClientClassificationContrast(optText, ansText, theoryConcepts);
      if (clsContrast) {
        rationale = clsContrast.rationale;
        optSource = clsContrast.sourceLabel;
      } else if (topCluesText && ansText) {
        rationale = `Opsi "${optText}" tidak sesuai dengan temuan kunci kasus ini (${topCluesText}) yang lebih mengarah pada ${ansKey} (${ansText}).`;
      } else if (ansText) {
        rationale = `Pilihan "${optText}" kurang tepat dibanding ${ansKey} (${ansText}) berdasarkan kriteria utama pertanyaan ini.`;
      } else {
        rationale = `Pilihan "${optText}" tidak memenuhi temuan kunci utama pada skenario kasus ini.`;
      }
    }

    wrongOptions.push({
      letter,
      text: optText,
      rationale,
      sourceLabel: optSource,
      isChosen,
    });
  }

  const chosenWrong = wrongOptions.find((w) => w.isChosen);
  const pitfalls = studySubtopic?.pitfalls ? [...studySubtopic.pitfalls] : [];
  const keyPearls = studySubtopic?.keyClues ? [...studySubtopic.keyClues] : [];

  const whyOthersWrong: MindflowWhyOthersWrong = {
    chosenWrong,
    wrongOptions,
    pitfalls,
    keyPearls,
  };

  return { whyAnswer, whyOthersWrong };
}
