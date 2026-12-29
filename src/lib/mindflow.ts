import type {
  ClassificationCard,
  Question,
  QuestionFocus,
  QuestionQualityFilter,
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

export const UNCERTAIN_KEY_FLAGS = new Set([
  'tanpa_kunci',
  'kunci_tidak_pasti',
  'penanda_kunci_ganda',
  'kunci_beda_antar_sumber',
  'kunci_vs_materi_janggal',
  'kunci_dari_judul_materi',
]);

export function isKeyUncertain(q: Question): boolean {
  const ans = (q.answer || '').trim();
  if (!ans || !q.options?.[ans] || !q.answerVerified) return true;
  const flags = q.flags || [];
  if (flags.some((fl) => UNCERTAIN_KEY_FLAGS.has(fl))) return true;
  if (flags.includes('kunci_inferensi') && q.factCheck?.status !== 'verified_clinical') {
    return true;
  }
  return false;
}

export function isKeyInferred(q: Question): boolean {
  return (
    Boolean((q.flags || []).includes('kunci_inferensi')) &&
    q.factCheck?.status !== 'verified_clinical'
  );
}

export function hasCompleteExplanation(q: Question): boolean {
  const hasMain =
    (q.explanationParagraphs?.length || 0) > 0 || (q.rationale || '').trim().length >= 40;
  const optCount = Object.values(q.optionRationales || {}).filter(
    (v) => typeof v === 'string' && v.trim().length >= 6
  ).length;
  return hasMain && optCount >= 2;
}

export function isQuestionQuizEligible(
  q: Question,
  opts: {
    mode: 'cbt' | 'practice';
    qualityFilter?: QuestionQualityFilter;
    hiddenIds?: Set<string> | string[];
  }
): boolean {
  const hiddenSet =
    opts.hiddenIds instanceof Set
      ? opts.hiddenIds
      : opts.hiddenIds && opts.hiddenIds.length > 0
        ? new Set(opts.hiddenIds)
        : null;
  if (hiddenSet && hiddenSet.has(q.id)) return false;

  if (opts.mode === 'cbt') {
    return q.activeForQuiz !== false && !isKeyUncertain(q) && Boolean(q.answerVerified);
  }

  const filter: QuestionQualityFilter = opts.qualityFilter || 'eligible';
  if (filter === 'all') return true;
  if (q.activeForQuiz === false) return false;
  if (filter === 'eligible') return true;

  if (filter === 'complete') {
    return !isKeyUncertain(q) && hasCompleteExplanation(q);
  }

  // 'verified_clinical'
  return (
    !isKeyUncertain(q) &&
    (q.factCheck?.status === 'verified_clinical' ||
      (q.sourceProvider === 'LevelUpFlash' && hasCompleteExplanation(q)))
  );
}

export function matchesCategoryFilter(q: Question, categoryFilter: string): boolean {
  if (!categoryFilter || categoryFilter === 'all') return true;
  if (categoryFilter === 'extra_2025') return q.sourceYear === 2025;
  if (categoryFilter === 'intensive_feb27') {
    return (
      q.sourceCategory === 'intensive_feb27' ||
      (q.alsoIn || []).some((t) => t.startsWith('Intensive UKDI Feb 27'))
    );
  }
  if (categoryFilter === 'try_out') {
    return q.sourceCategory === 'try_out' || q.sourceCategory === 'Tryout';
  }
  if (categoryFilter.startsWith('provider:')) {
    const provName = categoryFilter.slice('provider:'.length);
    return (q.sourceProvider || 'Mediko') === provName;
  }
  return q.sourceCategory === categoryFilter;
}

const SOURCE_CATEGORY_LABELS: Record<string, string> = {
  try_out: 'Try Out',
  Tryout: 'Try Out',
  Utama: 'Bank Utama',
  intensive_feb27: 'Intensive Feb 27',
  fast_uc: 'Fast UC',
  post_test: 'Post Test',
  pre_test: 'Pre Test',
  soal_pendalaman: 'Soal Pendalaman',
  drilling: 'Drilling Soal',
  to_akbar: 'TO Akbar',
  baper: 'Kelon Baper',
  prediksi: 'Kelon Prediksi',
  jawara: 'TO Jawara',
  recall: 'Recall UKNPDPD',
  coretan: 'Coretan Bimbel',
  latihan: 'Latihan Soal',
  materi: 'Materi Kelas',
  ukomnas: 'UKOMNAS',
  free_to: 'Free TO',
};

export function formatSourceCategoryLabel(category: string): string {
  const key = (category || '').trim();
  if (!key) return 'Bank Soal';
  return SOURCE_CATEGORY_LABELS[key] || key.replace(/_/g, ' ');
}

export interface MindflowOptionBreakdown {
  letter: string;
  text: string;
  rationale: string | null;
  isCorrect: boolean;
  isChosen: boolean;
  sourceLabel: WrongOptionSourceLabel | null;
}

export interface MindflowWhyAnswer {
  answerKey: string;
  answerText: string;
  diagnosis?: string;
  keyUncertain: boolean;
  keyInferred: boolean;
  focusKey: QuestionFocus;
  focusLabel: string;
  strategyTip: string;
  source: 'official' | 'option' | 'classification' | 'subtopic' | 'topic' | 'peer' | 'transcript' | 'fallback';
  sourceLabel: string;
  clues: string[];
  hasQuestionImage: boolean;
  theoryConcepts: MindflowClassificationPreview[];
  subtopicId?: string;
  subtopicTitle?: string;
  subtopicSkdi?: string;
  subtopicSummary?: string;
  materiSummary?: string;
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
  allOptionsBreakdown: MindflowOptionBreakdown[];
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
  type PoolItem = {
    text: string;
    kind: 'management' | 'diagnostics' | 'keyClue' | 'patho' | 'etiology' | 'prevention' | 'complication' | 'definition' | 'summary';
  };
  const pool: PoolItem[] = [];
  for (const m of subtopic.management || []) pool.push({ text: m, kind: 'management' });
  for (const d of subtopic.diagnostics || []) pool.push({ text: d, kind: 'diagnostics' });
  for (const cf of subtopic.clinicalFeatures || []) pool.push({ text: cf, kind: 'keyClue' });
  for (const k of subtopic.keyClues || []) pool.push({ text: k, kind: 'keyClue' });
  for (const et of subtopic.etiology || []) pool.push({ text: et, kind: 'etiology' });
  for (const pr of subtopic.prevention || []) pool.push({ text: pr, kind: 'prevention' });
  for (const cp of subtopic.complications || []) pool.push({ text: cp, kind: 'complication' });
  if (subtopic.pathophysiology) pool.push({ text: subtopic.pathophysiology, kind: 'patho' });
  if (subtopic.definition) pool.push({ text: subtopic.definition, kind: 'definition' });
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
      else if (focusKey === 'patofisiologi' && (item.kind === 'patho' || item.kind === 'etiology')) score += 2;
      else if (focusKey === 'pencegahan' && item.kind === 'prevention') score += 2;
      else if (focusKey === 'diagnosis' && (item.kind === 'keyClue' || item.kind === 'definition')) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestText = item.text;
    }
  }

  return bestScore >= 2 ? bestText : subtopic.definition || subtopic.summary || bestText;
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
  const clues =
    q.clues && q.clues.length > 0
      ? q.clues
      : q.clinicalClues && q.clinicalClues.length > 0
        ? q.clinicalClues
        : [];

  const keyUncertain = isKeyUncertain(q);
  const keyInferred = isKeyInferred(q);
  const ansKey = q.answer || '';
  const ansText = (ansKey && q.options?.[ansKey]) || '';
  const effectiveAnsText = keyUncertain ? '' : ansText;
  const targetBlob = `${effectiveAnsText} ${clues.join(' ')} ${q.rationale || ''} ${(q.keywords || []).join(' ')}`;

  const seenCardIds = new Set<string>();
  const theoryConcepts: MindflowClassificationPreview[] = [];

  for (const cid of q.classificationIds || []) {
    const card = classificationsMap[cid];
    if (card && !seenCardIds.has(card.id)) {
      seenCardIds.add(card.id);
      const matchedBullets = selectMatchedBullets(card, targetBlob, effectiveAnsText);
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
        const matchedBullets = selectMatchedBullets(card, targetBlob, effectiveAnsText);
        theoryConcepts.push({
          card,
          matchedBullets,
          otherBulletCount: Math.max(0, card.bullets.length - matchedBullets.length),
        });
      }
    }
  }

  const theoryPoint = selectBestSubtopicPoint(studySubtopic, focusKey, effectiveAnsText, clues, q.stem || '');
  const subtopicSummary = studySubtopic?.summary || undefined;
  const materiSummary = (q.materiSummary || '').trim() || undefined;

  const officialRat = (q.rationale || '').trim();
  const ansOptRat = (!keyUncertain && ansKey && q.optionRationales?.[ansKey]?.trim()) || '';
  const enrichedReasoning =
    !keyUncertain && q.reasoningSource !== 'transcript'
      ? (q.answerReasoning || '').trim()
      : '';

  let conclusionText = '';
  let extraNote: string | undefined;
  let conclusionSource: MindflowWhyAnswer['source'] = 'fallback';
  let sourceLabel = 'Ringkasan Pembahasan';
  let isOfficialMultiLine = false;

  if (keyUncertain) {
    if (officialRat.length >= 15) {
      conclusionText = officialRat;
      conclusionSource = 'official';
      sourceLabel = 'Catatan Sumber (Kunci Belum Pasti)';
      isOfficialMultiLine = true;
    } else if (theoryPoint) {
      conclusionText = `Kunci jawaban soal ini belum dapat dipastikan dari sumber (${(q.flags || []).join(', ') || 'tanpa kunci resmi'}). Telaah konsep ${studySubtopic?.title || 'materi terkait'}: ${theoryPoint}`;
      conclusionSource = 'subtopic';
      sourceLabel = 'Pembahasan Netral';
    } else {
      conclusionText =
        'Kunci jawaban soal ini belum terverifikasi atau terdapat ketidakkonsistenan di sumber asli. Bandingkan setiap opsi A–E secara netral dan rujuk materi standar.';
      conclusionSource = 'fallback';
      sourceLabel = 'Kunci Belum Pasti';
    }
  } else if (officialRat.length >= 35) {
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
          : conclusionSource === 'topic'
            ? 'Rujukan Slide Mediko'
            : conclusionSource === 'peer'
              ? 'Rujukan Konsep Diagnosis'
              : 'Ringkasan Pembahasan';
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
  } else {
    const lead = clues.length > 0 ? `Kata kunci kasus (${clues.slice(0, 3).join(', ')}) mengarah pada ` : 'Kunci terverifikasi adalah ';
    conclusionText = `${lead}${ansKey}${ansText ? ` (${ansText})` : ''}. Cocokkan temuan pada soal dengan klasifikasi & materi di bawah.`;
    conclusionSource = 'fallback';
    sourceLabel = 'Verifikasi Kunci';
  }

  const whyAnswer: MindflowWhyAnswer = {
    answerKey: keyUncertain ? '' : ansKey,
    answerText: keyUncertain ? '' : ansText,
    keyUncertain,
    keyInferred,
    focusKey,
    focusLabel: fMeta.label,
    strategyTip: fMeta.tip,
    source: conclusionSource,
    sourceLabel,
    clues,
    hasQuestionImage: Boolean(q.image),
    theoryConcepts,
    diagnosis: (q.diagnosis || '').trim() || undefined,
    subtopicId: studySubtopic?.id,
    subtopicTitle: studySubtopic?.title || topic?.title,
    subtopicSkdi: studySubtopic?.skdi || topic?.skdi,
    subtopicSummary,
    materiSummary,
    theoryPoint,
    pathophysiology: studySubtopic?.pathophysiology,
    diagnostics: studySubtopic?.diagnostics || [],
    management: studySubtopic?.management || [],
    conclusionText,
    extraNote,
    isOfficialMultiLine,
  };

  // Complete A-E option breakdown (alphabetic) & wrongOptions
  const optionEntries = Object.entries(q.options || {}).sort(([a], [b]) => a.localeCompare(b));
  const wrongOptions: MindflowWrongOption[] = [];
  const allOptionsBreakdown: MindflowOptionBreakdown[] = [];

  for (const [letter, rawOptText] of optionEntries) {
    const optText = (rawOptText || '').trim();
    if (!optText) continue;

    const isCorrectOpt = !keyUncertain && letter === ansKey;
    const isChosen = Boolean(chosen && chosen === letter);
    const officialOpt = (q.optionRationales?.[letter] || '').trim();
    const distractorHint = (q.distractorHints?.[letter] || '').trim();

    let optRationale: string | null = null;
    let optSource: WrongOptionSourceLabel | null = null;

    if (officialOpt.length >= 6) {
      optRationale = officialOpt;
      optSource = 'Pembahasan Resmi';
    } else if (!isCorrectOpt && distractorHint.length >= 10) {
      optRationale = distractorHint;
      optSource = 'Konsep Pembeda';
    } else if (!isCorrectOpt) {
      const clsContrast = findClientClassificationContrast(optText, effectiveAnsText, theoryConcepts);
      if (clsContrast) {
        optRationale = clsContrast.rationale;
        optSource = clsContrast.sourceLabel;
      }
    }

    allOptionsBreakdown.push({
      letter,
      text: optText,
      rationale: optRationale,
      isCorrect: isCorrectOpt,
      isChosen,
      sourceLabel: optSource,
    });

    if (!isCorrectOpt && optRationale) {
      wrongOptions.push({
        letter,
        text: optText,
        rationale: optRationale,
        sourceLabel: optSource || 'Kontras Kasus',
        isChosen,
      });
    }
  }

  const chosenWrong = wrongOptions.find((w) => w.isChosen);
  const pitfalls = studySubtopic?.pitfalls ? [...studySubtopic.pitfalls] : [];
  const keyPearls = studySubtopic?.keyClues ? [...studySubtopic.keyClues] : [];

  const whyOthersWrong: MindflowWhyOthersWrong = {
    chosenWrong,
    wrongOptions,
    allOptionsBreakdown,
    pitfalls,
    keyPearls,
  };

  return { whyAnswer, whyOthersWrong };
}
