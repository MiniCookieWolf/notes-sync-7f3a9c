import type {
  ClassificationCard,
  Question,
  QuestionFocus,
  StudySubtopic,
  TopicDetail,
} from './types';

export interface MindflowStep1 {
  focusKey: QuestionFocus;
  focusLabel: string;
  strategyTip: string;
  clues: string[];
  hasQuestionImage: boolean;
}

export interface MindflowClassificationPreview {
  card: ClassificationCard;
  matchedBullets: string[];
  otherBulletCount: number;
}

export interface MindflowStep2 {
  concepts: MindflowClassificationPreview[];
  subtopicId?: string;
  subtopicTitle?: string;
  subtopicSkdi?: string;
  subtopicSummary?: string;
  pathophysiology?: string;
  diagnostics: string[];
  management: string[];
}

export interface MindflowStep3 {
  answerKey: string;
  answerText: string;
  reasoning: string;
  extraNote?: string;
  source: 'official' | 'option' | 'classification' | 'subtopic' | 'peer' | 'transcript' | 'fallback';
  sourceLabel: string;
}

export interface MindflowOptionBreakdown {
  letter: string;
  text: string;
  rationale: string;
  isChosen: boolean;
  isCorrect: boolean;
}

export interface MindflowStep4 {
  chosenWrong?: {
    letter: string;
    text: string;
    rationale: string;
  };
  otherDistractors: MindflowOptionBreakdown[];
  pitfalls: string[];
  keyPearls: string[];
}

export interface QuestionMindflow {
  step1: MindflowStep1;
  step2: MindflowStep2;
  step3: MindflowStep3;
  step4: MindflowStep4;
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

function selectMatchedBullets(card: ClassificationCard, targetBlob: string, answerText: string): string[] {
  const targetTokens = tokenize(targetBlob);
  const ansLow = (answerText || '').toLowerCase().trim();
  const scored = card.bullets.map((b, idx) => {
    let score = overlapScore(targetTokens, b);
    if (ansLow && ansLow.length >= 4 && b.toLowerCase().includes(ansLow)) score += 6;
    return { b, idx, score };
  });
  scored.sort((x, y) => y.score - x.score || x.idx - y.idx);
  const positive = scored.filter((x) => x.score > 0).slice(0, 2).map((x) => x.b);
  if (positive.length > 0) return positive;
  return card.bullets.slice(0, 1);
}

function deriveFallbackClues(q: Question): string[] {
  const out: string[] = [];
  const s = q.stem || '';
  const td = s.match(/\bTD\s*[:=]?\s*(\d{2,3}\s*\/\s*\d{2,3})/i);
  if (td) out.push(`TD ${td[1].replace(/\s+/g, '')} mmHg`);
  const t = s.match(/\bsuhu\s*[:=]?\s*(3[4-9]|4[0-3](?:[.,]\d+)?)/i);
  if (t) out.push(`Suhu ${t[1]} °C`);
  for (const kw of q.keywords || []) {
    if (out.length >= 5) break;
    if (kw && kw.length >= 4 && s.toLowerCase().includes(kw.toLowerCase())) {
      out.push(kw);
    }
  }
  return out;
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

  const step1: MindflowStep1 = {
    focusKey,
    focusLabel: fMeta.label,
    strategyTip: fMeta.tip,
    clues,
    hasQuestionImage: Boolean(q.image),
  };

  const ansKey = q.answer || '';
  const ansText = (ansKey && q.options?.[ansKey]) || '';
  const targetBlob = `${ansText} ${q.rationale || ''} ${(q.keywords || []).join(' ')}`;

  const seenCardIds = new Set<string>();
  const concepts: MindflowClassificationPreview[] = [];

  for (const cid of q.classificationIds || []) {
    const card = classificationsMap[cid];
    if (card && !seenCardIds.has(card.id)) {
      seenCardIds.add(card.id);
      const matchedBullets = selectMatchedBullets(card, targetBlob, ansText);
      concepts.push({
        card,
        matchedBullets,
        otherBulletCount: Math.max(0, card.bullets.length - matchedBullets.length),
      });
    }
  }

  // Fallback match by exact heading inside materiSections if classificationIds absent
  if (concepts.length === 0 && q.materiSections?.length) {
    const allCards = Object.values(classificationsMap);
    for (const sec of q.materiSections) {
      const hLow = sec.heading.toLowerCase();
      const card = allCards.find((c) => c.heading.toLowerCase() === hLow);
      if (card && !seenCardIds.has(card.id)) {
        seenCardIds.add(card.id);
        const matchedBullets = selectMatchedBullets(card, targetBlob, ansText);
        concepts.push({
          card,
          matchedBullets,
          otherBulletCount: Math.max(0, card.bullets.length - matchedBullets.length),
        });
      }
    }
  }

  const step2: MindflowStep2 = {
    concepts,
    subtopicId: studySubtopic?.id,
    subtopicTitle: studySubtopic?.title || topic?.title,
    subtopicSkdi: studySubtopic?.skdi || topic?.skdi,
    subtopicSummary: studySubtopic?.summary || q.materiSummary || undefined,
    pathophysiology: studySubtopic?.pathophysiology,
    diagnostics: studySubtopic?.diagnostics || [],
    management: studySubtopic?.management || [],
  };

  // Step 3: Why is the answer correct?
  const officialRat = (q.rationale || '').trim();
  const ansOptRat = (ansKey && q.optionRationales?.[ansKey]?.trim()) || '';
  const enrichedReasoning = (q.answerReasoning || '').trim();

  let reasoning = '';
  let extraNote: string | undefined;
  let step3Source: MindflowStep3['source'] = 'fallback';
  let sourceLabel = 'Ringkasan Pembahasan';

  if (officialRat.length >= 35) {
    reasoning = officialRat;
    step3Source = 'official';
    sourceLabel = 'Pembahasan Utama';
    if (ansOptRat.length >= 20 && !officialRat.toLowerCase().includes(ansOptRat.slice(0, 28).toLowerCase())) {
      extraNote = ansOptRat;
    }
  } else if (ansOptRat.length >= 25) {
    reasoning = ansOptRat;
    step3Source = 'option';
    sourceLabel = `Rasional Opsi ${ansKey}`;
  } else if (enrichedReasoning.length >= 20) {
    reasoning = enrichedReasoning;
    step3Source = q.reasoningSource || 'subtopic';
    sourceLabel =
      step3Source === 'classification'
        ? 'Berbasis Klasifikasi Klinis'
        : step3Source === 'subtopic'
          ? 'Berbasis Materi High-Yield'
          : step3Source === 'peer'
            ? 'Rujukan Soal Diagnosis Sama'
            : 'Kutipan Kuliah Mediko';
  } else if (concepts.length > 0 && concepts[0].matchedBullets.length > 0) {
    reasoning = `Berdasarkan ${concepts[0].card.heading}: ${concepts[0].matchedBullets[0]}`;
    step3Source = 'classification';
    sourceLabel = 'Klasifikasi Medis';
  } else if (studySubtopic?.summary) {
    reasoning = `Pilihan "${ansText || ansKey}" selaras dengan konsep ${studySubtopic.title}: ${studySubtopic.summary}`;
    step3Source = 'subtopic';
    sourceLabel = 'Materi High-Yield';
  } else if (officialRat.length > 0) {
    reasoning = officialRat;
    step3Source = 'official';
    sourceLabel = 'Catatan Jawaban';
  } else if (q.answerVerified) {
    reasoning = `Kunci terverifikasi adalah ${ansKey}${ansText ? ` (${ansText})` : ''}. Cocokkan ciri kunci kasus pada Langkah 1 dengan konsep diagnosis/terapi utama pada Langkah 2.`;
    step3Source = 'fallback';
    sourceLabel = 'Verifikasi Kunci';
  } else {
    reasoning = `Kunci tercatat sebagai ${ansKey}${ansText ? ` (${ansText})` : ''} (belum terverifikasi penuh). Telaah kembali temuan klinis dan referensi materi di bawah.`;
    step3Source = 'fallback';
    sourceLabel = 'Belum Terverifikasi';
  }

  const step3: MindflowStep3 = {
    answerKey: ansKey,
    answerText: ansText,
    reasoning,
    extraNote,
    source: step3Source,
    sourceLabel,
  };

  // Step 4: Distractor elimination & exam pitfalls
  const optionEntries = Object.entries(q.options || {});
  let chosenWrong: MindflowStep4['chosenWrong'];
  const otherDistractors: MindflowOptionBreakdown[] = [];

  for (const [letter, optText] of optionEntries) {
    if (letter === ansKey) continue;
    const rawOptRat = (q.optionRationales?.[letter] || '').trim();
    const isChosen = Boolean(chosen && chosen === letter);

    if (isChosen) {
      const hint =
        rawOptRat ||
        `Opsi ${letter} ("${optText}") kurang tepat dibanding ${ansKey}${ansText ? ` ("${ansText}")` : ''}. Periksa ulang kriteria pembeda pada Langkah 2 agar tidak terjebak pengecoh.`;
      chosenWrong = {
        letter,
        text: optText,
        rationale: hint,
      };
    } else if (rawOptRat) {
      otherDistractors.push({
        letter,
        text: optText,
        rationale: rawOptRat,
        isChosen: false,
        isCorrect: false,
      });
    }
  }

  const pitfalls = studySubtopic?.pitfalls ? [...studySubtopic.pitfalls] : [];
  const keyPearls = studySubtopic?.keyClues ? [...studySubtopic.keyClues] : [];

  const step4: MindflowStep4 = {
    chosenWrong,
    otherDistractors,
    pitfalls,
    keyPearls,
  };

  return { step1, step2, step3, step4 };
}
