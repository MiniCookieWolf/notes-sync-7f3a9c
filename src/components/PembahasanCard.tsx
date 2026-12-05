import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  MessageSquarePlus,
  MessageSquareWarning,
  PlayCircle,
  Sparkles,
  Target,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { buildQuestionMindflow } from '../lib/mindflow';
import { previewSRSIntervals, type SRSRating } from '../lib/srs';
import type {
  ClassificationCard,
  Question,
  QuestionFeedbackRecord,
  SRSRecord,
  StudyResourceTarget,
  StudySubtopic,
  TopicDetail,
} from '../lib/types';

interface PembahasanCardProps {
  q: Question;
  chosen: string;
  topic?: TopicDetail | null;
  classificationsMap?: Record<string, ClassificationCard>;
  studySubtopic?: StudySubtopic | null;
  relatedSubtopics?: StudySubtopic[];
  dark: boolean;
  mode: 'practice' | 'cbt' | 'review';
  rated?: SRSRating;
  srsSnapshot?: SRSRecord;
  savedNote: string;
  questionFeedbacks?: QuestionFeedbackRecord[];
  onRate: (rating: SRSRating) => void;
  onSaveNote: (note: string) => void;
  onZoomImage: (url: string) => void;
  onOpenResource?: (target: StudyResourceTarget) => void;
  onOpenFeedback?: () => void;
}

const LEAD_PHRASES = [
  'Alasan jawaban benar:',
  'Jawaban benar:',
  'Diagnosis:',
  'Mekanisme:',
  'Patofisiologi:',
  'Tatalaksana:',
  'Terapi:',
  'Gold standard:',
  'Pemeriksaan penunjang:',
  'Klasifikasi:',
  'Rasional:',
  'Kesimpulan:',
  'Catatan:',
];

function renderFormattedLine(raw: string, idx: number, dark: boolean) {
  const clean = raw.replace(/^•\s*/, '').trim();
  if (!clean) return null;

  const colonIdx = clean.indexOf(':');
  const hasLead =
    LEAD_PHRASES.some((p) => clean.toLowerCase().startsWith(p.toLowerCase())) ||
    (colonIdx > 2 && colonIdx <= 28 && !clean.slice(0, colonIdx).includes('. '));

  if (clean.endsWith(':')) {
    return (
      <p
        key={idx}
        className={`text-[11px] font-extrabold uppercase tracking-wider pt-1 ${
          dark ? 'text-emerald-300' : 'text-emerald-800'
        }`}
      >
        {clean}
      </p>
    );
  }

  return (
    <div key={idx} className="flex items-start gap-2 text-xs leading-relaxed">
      <span
        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
          dark ? 'bg-emerald-400' : 'bg-emerald-600'
        }`}
      />
      <p className="flex-1">
        {hasLead && colonIdx > 0 ? (
          <>
            <strong className={`font-bold ${dark ? 'text-emerald-300' : 'text-emerald-900'}`}>
              {clean.slice(0, colonIdx + 1)}
            </strong>
            {clean.slice(colonIdx + 1)}
          </>
        ) : (
          clean
        )}
      </p>
    </div>
  );
}

const TRAILING_JOIN_WORDS = new Set([
  'dan', 'atau', 'yang', 'dengan', 'pada', 'di', 'ke', 'dari', 'untuk',
  'seperti', 'yaitu', 'adalah', 'karena', 'sehingga', 'namun', 'tetapi',
  'oleh', 'dalam', 'serta', 'dapat', 'tidak', 'saat', 'jika', 'bila',
  'secara', 'antara', 'terhadap', 'akibat', 'berupa', 'melalui', 'hingga',
  'sampai', 'sebagai', 'sejak', 'maupun', 'bahkan', 'lebih', 'kurang',
  'paling', 'sangat', 'bahwa', 'agar', 'supaya',
]);

function startsNewItem(line: string): boolean {
  if (/^(?:[•∙▪‣→]|->|-\s+|\d+[.)]\s+|[A-E][.)]\s+|[A-E](?:\s+Salah)?\s*:)/i.test(line)) {
    return true;
  }
  const colonIdx = line.indexOf(':');
  if (colonIdx > 2 && colonIdx <= 28 && !line.slice(0, colonIdx).includes('. ')) {
    return true;
  }
  return false;
}

function mergeWrappedLines(rawLines: string[]): string[] {
  const out: string[] = [];
  for (const raw of rawLines) {
    const cur = raw.trim();
    if (!cur) continue;
    if (out.length === 0) {
      out.push(cur);
      continue;
    }
    const prev = out[out.length - 1];
    const prevEndsSentence = /[.!?:;]$/.test(prev);
    const prevEndsConnector = /[,+/(\-–—]$/.test(prev);
    const prevWords = prev.replace(/[^\w\s]/g, ' ').trim().split(/\s+/);
    const lastWord = (prevWords[prevWords.length - 1] || '').toLowerCase();
    const curStartsLower = /^[a-z0-9(%]/.test(cur);

    if (
      !startsNewItem(cur) &&
      !prevEndsSentence &&
      (curStartsLower || prevEndsConnector || TRAILING_JOIN_WORDS.has(lastWord))
    ) {
      out[out.length - 1] = `${prev} ${cur}`;
    } else {
      out.push(cur);
    }
  }
  return out;
}

export function PembahasanCard({
  q,
  chosen,
  topic,
  classificationsMap = {},
  studySubtopic = null,
  relatedSubtopics = [],
  dark,
  mode,
  rated,
  srsSnapshot,
  savedNote,
  questionFeedbacks = [],
  onRate,
  onSaveNote,
  onZoomImage,
  onOpenResource,
  onOpenFeedback,
}: PembahasanCardProps) {
  const [showNoteBox, setShowNoteBox] = useState(false);
  const [noteDraft, setNoteDraft] = useState(savedNote);

  const base = import.meta.env.BASE_URL;
  const isCorrect = q.answerVerified ? chosen === q.answer : rated !== 'again';
  const srsPreview = previewSRSIntervals(srsSnapshot, q.id, q.specialty, isCorrect);

  const mindflow = buildQuestionMindflow(q, chosen || null, classificationsMap, studySubtopic, topic);
  const { whyAnswer, whyOthersWrong } = mindflow;

  const rationaleLines = mergeWrappedLines(
    (q.rationale || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
  );

  const shownClassHeadings = new Set(whyAnswer.theoryConcepts.map((c) => c.card.heading.toLowerCase()));

  const extraSlideSections = (q.materiSections || [])
    .filter((sec) => !shownClassHeadings.has((sec.heading || '').toLowerCase()))
    .map((sec) => ({
      ...sec,
      bullets: mergeWrappedLines(sec.bullets || []),
    }));

  const topicSections = (topic?.sections || []).map((sec) => ({
    ...sec,
    bullets: mergeWrappedLines(sec.bullets || []),
  }));

  // Combine mnemonics from question + linked topic without duplicates
  const allMnemonics = Array.from(
    new Set([...(q.mnemonics || []), ...(topic?.mnemonics || [])])
  ).slice(0, 6);

  // Combine visual diagrams/tables from question explanation slides + linked topic
  const visualImages = Array.from(
    new Set([
      ...(q.explanationImages || []).map((p) => `${base}${p.replace(/^\/+/, '')}`),
      ...(topic?.slideImages || []).map((p) => `${base}${p.replace(/^\/+/, '')}`),
    ])
  ).slice(0, 3);

  const skdiBadge =
    studySubtopic?.skdi ||
    (q.materiSections || []).find((s) => s.skdi)?.skdi ||
    topic?.skdi ||
    whyAnswer.theoryConcepts[0]?.card.skdi ||
    '';

  const subClassCards = whyAnswer.theoryConcepts.map((c) => c.card);
  const allRelatedSubtopics = [
    ...(studySubtopic ? [studySubtopic] : []),
    ...relatedSubtopics.filter((r) => r.id !== studySubtopic?.id),
  ];

  const remainingWrongOptions = whyOthersWrong.chosenWrong
    ? whyOthersWrong.wrongOptions.filter((w) => w.letter !== whyOthersWrong.chosenWrong!.letter)
    : whyOthersWrong.wrongOptions;

  return (
    <section
      className={`space-y-4 rounded-3xl border p-4 shadow-sm ${
        dark ? 'border-slate-800 bg-slate-900/95 text-slate-100' : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      {/* Header Banner: Result + Key + SKDI */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b pb-3 ${dark ? 'border-slate-800/80' : 'border-slate-200'}`}>
        <div className="flex flex-wrap items-center gap-2">
          {q.answerVerified ? (
            isCorrect ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold ${
                  dark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" /> Benar • Kunci {q.answer}
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold ${
                  dark ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                <XCircle className="h-4 w-4" /> Jawabanmu {chosen || '-'} • Kunci {q.answer}
              </span>
            )
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold ${
                dark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-50 text-amber-900 border border-amber-300'
              }`}
            >
              <BookOpenCheck className="h-4 w-4" /> Soal Tanpa Kunci Resmi
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {skdiBadge && (
            <span
              className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                dark ? 'bg-cyan-500/15 text-cyan-300' : 'bg-cyan-50 text-cyan-800 border border-cyan-200'
              }`}
            >
              SKDI {skdiBadge}
            </span>
          )}
        </div>
      </div>

      {/* Notice for unverified questions */}
      {!q.answerVerified && mode !== 'cbt' && (
        <div
          className={`rounded-2xl border p-3 text-xs leading-relaxed ${
            dark ? 'border-amber-500/30 bg-amber-500/10 text-amber-200' : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          Soal ini belum memiliki kunci resmi dari sumbernya. Simak alur pikir &amp; referensi lalu <strong>nilai sendiri jawabanmu</strong> di bawah (<em>Lagi</em> = salah, <em>Sulit / Bisa / Mudah</em> = benar).
        </div>
      )}

      {/* === BAGIAN 1 (SELALU DI AWAL): MENGAPA JAWABANNYA [KUNCI]? === */}
      <div
        className={`rounded-2xl border-l-4 border-emerald-500 border p-4 space-y-3.5 ${
          dark ? 'border-emerald-700/60 bg-emerald-950/20' : 'border-emerald-200 bg-emerald-50/55'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
              1
            </span>
            <h3 className={`text-sm font-extrabold ${dark ? 'text-emerald-200' : 'text-emerald-950'}`}>
              Mengapa Jawabannya {whyAnswer.answerKey ? `${whyAnswer.answerKey}` : 'Ini'}?
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                dark
                  ? 'bg-sky-950 text-sky-300 border border-sky-700/60'
                  : 'bg-sky-50 text-sky-800 border border-sky-200'
              }`}
            >
              Fokus: {whyAnswer.focusLabel}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                dark ? 'bg-emerald-900/80 text-emerald-200' : 'bg-emerald-200/80 text-emerald-900'
              }`}
            >
              {whyAnswer.sourceLabel}
            </span>
          </div>
        </div>

        {whyAnswer.answerText && (
          <div
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold border ${
              dark
                ? 'bg-emerald-900/45 text-emerald-100 border-emerald-700/60'
                : 'bg-white text-emerald-900 border-emerald-200'
            }`}
          >
            <CheckCircle2 className={`h-4 w-4 shrink-0 ${dark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span>
              Kunci {whyAnswer.answerKey}: {whyAnswer.answerText}
            </span>
          </div>
        )}

        {/* Vertical Sequential Reasoning Chain: 1. Kata Kunci -> 2. Teori -> 3. Jadi Jawabannya */}
        <div className={`relative space-y-3 pl-5 border-l-2 ml-2.5 ${dark ? 'border-emerald-700/60' : 'border-emerald-300'}`}>
          {/* Langkah 1: Kata Kunci di Soal */}
          <div className="relative space-y-1.5">
            <span
              className={`absolute -left-[29px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-extrabold ${
                dark ? 'bg-amber-500 text-slate-950' : 'bg-amber-500 text-white'
              }`}
            >
              1
            </span>
            <p className={`text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${dark ? 'text-amber-300' : 'text-amber-900'}`}>
              <Target className="h-3.5 w-3.5" /> Kata Kunci di Soal
            </p>
            {whyAnswer.clues.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {whyAnswer.clues.map((clue, i) => (
                  <span
                    key={i}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                      dark
                        ? 'bg-slate-800/90 text-amber-200 border border-slate-700'
                        : 'bg-amber-50 text-amber-950 border border-amber-200'
                    }`}
                  >
                    {clue}
                  </span>
                ))}
              </div>
            ) : (
              <p className={`text-xs leading-relaxed ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
                Simak temuan klinis utama pada skenario soal di atas.
              </p>
            )}
            <p className={`text-[11px] leading-relaxed ${dark ? 'text-slate-300/90' : 'text-slate-600'}`}>
              {whyAnswer.strategyTip}
            </p>
          </div>

          {/* Langkah 2: Teori & Algoritma */}
          <div className="relative space-y-2">
            <span
              className={`absolute -left-[29px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-extrabold ${
                dark ? 'bg-indigo-500 text-white' : 'bg-indigo-600 text-white'
              }`}
            >
              2
            </span>
            <p className={`text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${dark ? 'text-indigo-300' : 'text-indigo-900'}`}>
              <Layers className="h-3.5 w-3.5" /> Teori &amp; Algoritma Klinis
            </p>

            {whyAnswer.theoryConcepts.map((preview) => (
              <div
                key={preview.card.id}
                className={`rounded-xl border p-3 space-y-2 ${
                  dark ? 'border-indigo-700/60 bg-slate-900/90' : 'border-indigo-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-extrabold ${dark ? 'text-indigo-300' : 'text-indigo-900'}`}>
                      {preview.card.heading}
                    </p>
                    {preview.card.quickRule && (
                      <p className={`text-[11px] mt-0.5 leading-snug ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                        {preview.card.quickRule}
                      </p>
                    )}
                  </div>
                  {onOpenResource && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenResource({
                          kind: 'classification',
                          card: preview.card,
                          highlightAnswer: whyAnswer.answerText,
                          relatedSubtopics: allRelatedSubtopics,
                        })
                      }
                      className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        dark
                          ? 'bg-indigo-900 text-indigo-100 hover:bg-indigo-800'
                          : 'bg-indigo-100 text-indigo-900 hover:bg-indigo-200'
                      }`}
                    >
                      <Layers className="h-3 w-3" />
                      Lihat Tabel Lengkap ({preview.card.bullets.length} poin)
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  {preview.matchedBullets.map((b, bi) => (
                    <div
                      key={bi}
                      className={`rounded-lg px-2.5 py-1.5 text-xs leading-relaxed border ${
                        dark
                          ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-100'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      {b}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {(whyAnswer.theoryPoint || whyAnswer.subtopicSummary) && (
              <div
                className={`rounded-xl border p-3 space-y-1.5 ${
                  dark ? 'border-slate-700/80 bg-slate-900/80' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs font-bold ${dark ? 'text-teal-300' : 'text-teal-800'}`}>
                    {whyAnswer.subtopicTitle || 'Konsep Inti High-Yield'}
                    {whyAnswer.subtopicSkdi ? ` • SKDI ${whyAnswer.subtopicSkdi}` : ''}
                  </span>
                  {studySubtopic && onOpenResource && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenResource({
                          kind: 'subtopic',
                          subtopic: studySubtopic,
                          classifications: subClassCards,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        dark
                          ? 'bg-teal-900 text-teal-100 hover:bg-teal-800'
                          : 'bg-teal-100 text-teal-900 hover:bg-teal-200'
                      }`}
                    >
                      <BookOpen className="h-3 w-3" />
                      Buka Materi Lengkap
                    </button>
                  )}
                </div>
                {whyAnswer.theoryPoint && (
                  <p className={`text-xs leading-relaxed font-medium ${dark ? 'text-slate-100' : 'text-slate-800'}`}>
                    {whyAnswer.theoryPoint}
                  </p>
                )}
                {whyAnswer.subtopicSummary && whyAnswer.subtopicSummary !== whyAnswer.theoryPoint && (
                  <p className={`text-[11px] leading-relaxed ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {whyAnswer.subtopicSummary}
                  </p>
                )}
              </div>
            )}

            {whyAnswer.theoryConcepts.length === 0 && !whyAnswer.theoryPoint && !whyAnswer.subtopicSummary && (
              <p className={`text-xs leading-relaxed ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
                Cocokkan pola kata kunci pada Langkah 1 dengan prinsip utama fokus pertanyaan ({whyAnswer.focusLabel}).
              </p>
            )}
          </div>

          {/* Langkah 3: Jadi, Inilah Jawabannya */}
          <div className="relative space-y-1.5">
            <span
              className={`absolute -left-[29px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-extrabold ${
                dark ? 'bg-emerald-500 text-slate-950' : 'bg-emerald-600 text-white'
              }`}
            >
              3
            </span>
            <p className={`text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${dark ? 'text-emerald-300' : 'text-emerald-900'}`}>
              <Lightbulb className="h-3.5 w-3.5" /> Jadi, Inilah Jawabannya
            </p>
            <div
              className={`rounded-xl border p-3 space-y-1.5 ${
                dark ? 'border-emerald-700/50 bg-slate-900/90' : 'border-emerald-200 bg-white'
              }`}
            >
              {whyAnswer.isOfficialMultiLine && rationaleLines.length > 0 ? (
                <div className="space-y-1.5">
                  {rationaleLines.map((ln, i) => renderFormattedLine(ln, i, dark))}
                </div>
              ) : (
                <p className={`text-xs leading-relaxed ${dark ? 'text-slate-100' : 'text-slate-800'}`}>
                  {whyAnswer.conclusionText}
                </p>
              )}

              {whyAnswer.extraNote && (
                <p className={`text-xs leading-relaxed pt-1.5 border-t ${dark ? 'border-emerald-800/50 text-emerald-200' : 'border-emerald-200 text-emerald-900'}`}>
                  {whyAnswer.extraNote}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* === BAGIAN 2: MENGAPA OPSI LAIN SALAH? === */}
      {(whyOthersWrong.wrongOptions.length > 0 || whyOthersWrong.pitfalls.length > 0) && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            dark ? 'border-slate-700/80 bg-slate-950/60' : 'border-slate-200 bg-slate-50/90'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-600 text-xs font-extrabold text-white">
                2
              </span>
              <h3 className={`text-sm font-extrabold ${dark ? 'text-slate-100' : 'text-slate-900'}`}>
                Mengapa Opsi Lain Salah?
              </h3>
            </div>
            {whyOthersWrong.wrongOptions.length > 0 && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {whyOthersWrong.wrongOptions.length} opsi pengecoh
              </span>
            )}
          </div>

          {whyOthersWrong.chosenWrong && (
            <div
              className={`space-y-2 rounded-xl border p-3 ${
                dark ? 'border-rose-500/35 bg-rose-950/25' : 'border-rose-200 bg-rose-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={`text-[11px] font-extrabold uppercase tracking-wider ${dark ? 'text-rose-300' : 'text-rose-800'}`}>
                  Pilihanmu ({whyOthersWrong.chosenWrong.letter}) vs Kunci ({q.answer})
                </p>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                    dark ? 'bg-rose-900/70 text-rose-200' : 'bg-rose-200/70 text-rose-900'
                  }`}
                >
                  {whyOthersWrong.chosenWrong.sourceLabel}
                </span>
              </div>
              <div
                className={`rounded-lg p-2.5 text-xs leading-relaxed ${
                  dark ? 'bg-slate-950/70 text-rose-200' : 'bg-white text-rose-900 border border-rose-200'
                }`}
              >
                <span className="font-extrabold">
                  Kamu pilih {whyOthersWrong.chosenWrong.letter} ({whyOthersWrong.chosenWrong.text}):{' '}
                </span>
                {whyOthersWrong.chosenWrong.rationale}
              </div>
              <div
                className={`rounded-lg p-2.5 text-xs leading-relaxed ${
                  dark
                    ? 'bg-emerald-950/50 text-emerald-200 border border-emerald-500/30'
                    : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                }`}
              >
                <span className="font-extrabold">Kunci benar {q.answer}: </span>
                {q.optionRationales?.[q.answer] || q.options[q.answer]}
              </div>
            </div>
          )}

          {remainingWrongOptions.length > 0 && (
            <div className="space-y-1.5">
              {remainingWrongOptions.map((w) => (
                <div
                  key={w.letter}
                  className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                    dark ? 'border-slate-800 bg-slate-900/80 text-slate-300' : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold ${
                      dark ? 'bg-slate-700 text-slate-200' : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {w.letter}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className={`font-bold ${dark ? 'text-slate-100' : 'text-slate-900'}`}>{w.text}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          w.sourceLabel === 'Pembahasan Resmi'
                            ? dark
                              ? 'bg-cyan-950 text-cyan-300'
                              : 'bg-cyan-50 text-cyan-800'
                            : w.sourceLabel === 'Konsep Pembeda' || w.sourceLabel === 'Tabel Klasifikasi'
                              ? dark
                                ? 'bg-indigo-950 text-indigo-300'
                                : 'bg-indigo-50 text-indigo-800'
                              : dark
                                ? 'bg-slate-800 text-slate-400'
                                : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {w.sourceLabel}
                      </span>
                    </div>
                    <p className={dark ? 'text-slate-300' : 'text-slate-700'}>{w.rationale}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {whyOthersWrong.pitfalls.length > 0 && (
            <div
              className={`rounded-xl border p-3 space-y-1 text-xs leading-relaxed ${
                dark
                  ? 'border-amber-600/40 bg-amber-950/30 text-amber-100'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <div className={`text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${dark ? 'text-amber-300' : 'text-amber-800'}`}>
                <AlertTriangle className="h-3.5 w-3.5" />
                Jebakan Soal UKMPPD
              </div>
              <ul className="list-disc pl-4 space-y-1">
                {whyOthersWrong.pitfalls.map((pf, i) => (
                  <li key={i}>{pf}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* === SUMBER BELAJAR TERKAIT (KLIK UNTUK PELAJARI) === */}
      {(whyAnswer.theoryConcepts.length > 0 ||
        allRelatedSubtopics.length > 0 ||
        topic ||
        visualImages.length > 0 ||
        (q.videos && q.videos.length > 0)) && (
        <div
          className={`rounded-2xl border p-3.5 space-y-2 ${
            dark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <p className={`text-[11px] font-extrabold uppercase tracking-wider ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
            Sumber Belajar Terkait (Klik untuk Pelajari)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {whyAnswer.theoryConcepts.map((c) =>
              onOpenResource ? (
                <button
                  key={`chip-cls-${c.card.id}`}
                  type="button"
                  onClick={() =>
                    onOpenResource({
                      kind: 'classification',
                      card: c.card,
                      highlightAnswer: whyAnswer.answerText,
                      relatedSubtopics: allRelatedSubtopics,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    dark
                      ? 'border-indigo-700/70 bg-indigo-950/60 text-indigo-200 hover:bg-indigo-900'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" />
                  {c.card.heading}
                </button>
              ) : null
            )}

            {allRelatedSubtopics.map((sub, i) =>
              onOpenResource ? (
                <button
                  key={`chip-sub-${sub.id}`}
                  type="button"
                  onClick={() =>
                    onOpenResource({
                      kind: 'subtopic',
                      subtopic: sub,
                      classifications: subClassCards,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    i === 0
                      ? dark
                        ? 'border-teal-700/70 bg-teal-950/60 text-teal-200 hover:bg-teal-900'
                        : 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                      : dark
                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  {i === 0 ? `Materi Utama: ${sub.title}` : `Topik Terkait: ${sub.title}`}
                </button>
              ) : null
            )}

            {topic && onOpenResource && (
              <button
                type="button"
                onClick={() =>
                  onOpenResource({
                    kind: 'topic',
                    topic,
                    specialty: q.specialty,
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  dark
                    ? 'border-cyan-700/70 bg-cyan-950/50 text-cyan-200 hover:bg-cyan-900'
                    : 'border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-100'
                }`}
              >
                <BookOpenCheck className="h-3.5 w-3.5 shrink-0" />
                Slide Mediko: {topic.title}
              </button>
            )}

            {visualImages.length > 0 && (
              <button
                type="button"
                onClick={() => onZoomImage(visualImages[0])}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  dark
                    ? 'border-violet-700/70 bg-violet-950/50 text-violet-200 hover:bg-violet-900'
                    : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100'
                }`}
              >
                <ZoomIn className="h-3.5 w-3.5 shrink-0" />
                Lihat Diagram ({visualImages.length})
              </button>
            )}

            {q.videos && q.videos.length > 0 && (
              <a
                href={q.videos[0].url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  dark
                    ? 'border-rose-700/70 bg-rose-950/50 text-rose-200 hover:bg-rose-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                }`}
              >
                <PlayCircle className="h-3.5 w-3.5 shrink-0" />
                Video ▶ {q.videos[0].timestamp}
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* Jembatan Keledai / Mnemonic Callout */}
      {allMnemonics.length > 0 && (
        <div
          className={`rounded-2xl border p-3.5 space-y-2 ${
            dark ? 'border-amber-500/30 bg-amber-500/10' : 'border-amber-200 bg-amber-50'
          }`}
        >
          <p
            className={`flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider ${
              dark ? 'text-amber-300' : 'text-amber-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> Jembatan Keledai &amp; Poin Hafalan
          </p>
          <div className="flex flex-wrap gap-1.5">
            {allMnemonics.map((mn, i) => (
              <span
                key={i}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  dark ? 'bg-amber-500/20 text-amber-200' : 'bg-amber-200/70 text-amber-950'
                }`}
              >
                {mn}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Materi Slide Tambahan (Collapsed by Default) */}
      {(extraSlideSections.length > 0 || topicSections.length > 0) && (
        <details
          className={`rounded-2xl border ${
            dark ? 'border-cyan-500/25 bg-cyan-950/15' : 'border-cyan-200 bg-cyan-50/50'
          }`}
        >
          <summary
            className={`flex w-full cursor-pointer select-none items-center justify-between p-3.5 text-[11px] font-extrabold uppercase tracking-wider list-none ${
              dark ? 'text-cyan-300' : 'text-cyan-800'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" />
              Materi Slide Tambahan ({extraSlideSections.length + topicSections.length} bagian)
            </span>
            <ChevronDown className="h-4 w-4 shrink-0" />
          </summary>

          <div className="space-y-3 px-3.5 pb-3.5">
            {extraSlideSections.map((sec, sIdx) => (
              <div
                key={`qsec-${sIdx}`}
                className={`rounded-xl p-3 space-y-1.5 ${
                  dark ? 'bg-slate-950/60' : 'bg-white border border-cyan-100'
                }`}
              >
                <p className={`text-xs font-extrabold ${dark ? 'text-cyan-300' : 'text-cyan-900'}`}>
                  {sec.heading}
                </p>
                <div className="space-y-1">
                  {sec.bullets.map((b, bi) => (
                    <div
                      key={bi}
                      className={`flex items-start gap-2 text-xs leading-relaxed ${
                        dark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      <span
                        className={`mt-1.5 h-1 w-1 shrink-0 rounded-full ${
                          dark ? 'bg-cyan-400' : 'bg-cyan-700'
                        }`}
                      />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {topicSections.map((sec, tIdx) => (
              <div
                key={`tsec-${tIdx}`}
                className={`rounded-xl p-3 space-y-1.5 ${
                  dark ? 'bg-slate-950/60' : 'bg-white border border-emerald-100'
                }`}
              >
                <p className={`text-xs font-extrabold ${dark ? 'text-emerald-300' : 'text-emerald-900'}`}>
                  {sec.heading}
                </p>
                <div className="space-y-1">
                  {sec.bullets.map((b, bi) => (
                    <div
                      key={bi}
                      className={`flex items-start gap-2 text-xs leading-relaxed ${
                        dark ? 'text-slate-200' : 'text-slate-800'
                      }`}
                    >
                      <span
                        className={`mt-1.5 h-1 w-1 shrink-0 rounded-full ${
                          dark ? 'bg-emerald-400' : 'bg-emerald-700'
                        }`}
                      />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Visual Gambar / Tabel / Diagram */}
      {visualImages.length > 0 && (
        <div className="space-y-2">
          <p
            className={`flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider ${
              dark ? 'text-violet-300' : 'text-violet-800'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Diagram, Tabel &amp; Gambar Terkait ({visualImages.length})
          </p>
          <div className={`grid gap-2 ${visualImages.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {visualImages.map((imgSrc, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onZoomImage(imgSrc)}
                className={`group relative cursor-zoom-in overflow-hidden rounded-2xl border text-left ${
                  dark ? 'border-slate-700/70 bg-black/30' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <img
                  src={imgSrc}
                  alt={`Slide pembahasan ${idx + 1}`}
                  className="max-h-56 w-full object-contain"
                />
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <ZoomIn className="h-3 w-3" /> Perbesar
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Link Video & Timestamp */}
      {q.videos && q.videos.length > 0 && (
        <div className="space-y-2 pt-1">
          <p
            className={`flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider ${
              dark ? 'text-rose-300' : 'text-rose-800'
            }`}
          >
            <PlayCircle className="h-3.5 w-3.5" />
            Link Video &amp; Timestamp Pembahasan
          </p>
          {q.videos.map((v, vi) => (
            <a
              key={vi}
              href={v.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex flex-col gap-1.5 rounded-xl border p-3 transition active:scale-[0.99] ${
                dark
                  ? 'border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20'
                  : 'border-rose-200 bg-rose-50 hover:bg-rose-100'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-bold truncate ${dark ? 'text-rose-200' : 'text-rose-900'}`}>
                    {v.title}
                  </p>
                  <p className={`text-[10px] truncate ${dark ? 'text-rose-300/75' : 'text-rose-700'}`}>
                    {v.playlist}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white">
                  ▶ {v.timestamp}
                  <ExternalLink className="h-3 w-3" />
                </span>
              </div>
              {v.snippet && (
                <p className={`text-[11px] italic line-clamp-2 ${dark ? 'text-slate-300/90' : 'text-slate-700'}`}>
                  &ldquo;{v.snippet}&rdquo;
                </p>
              )}
            </a>
          ))}
        </div>
      )}

      <p className={`text-[10px] font-mono ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
        Kode: {q.id} • Sumber: {q.sourceFile}
      </p>

      {/* Catatan Pribadi & Feedback Pembahasan */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!showNoteBox ? (
            <button
              type="button"
              onClick={() => {
                setNoteDraft(savedNote);
                setShowNoteBox(true);
              }}
              className={`inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium ${
                dark ? 'text-slate-400 hover:text-cyan-400' : 'text-slate-600 hover:text-cyan-700'
              }`}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              {savedNote ? 'Edit Catatan Pribadi' : 'Tambah Catatan / Mnemonic Sendiri'}
            </button>
          ) : (
            <span />
          )}

          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                dark
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
              }`}
            >
              <MessageSquareWarning className="h-3.5 w-3.5 shrink-0" />
              <span>Beri Feedback Pembahasan</span>
              {questionFeedbacks.length > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                    questionFeedbacks.every((fb) => fb.status === 'sent')
                      ? dark
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'bg-emerald-200 text-emerald-900'
                      : dark
                        ? 'bg-amber-500/30 text-amber-100'
                        : 'bg-amber-200 text-amber-950'
                  }`}
                >
                  {questionFeedbacks.every((fb) => fb.status === 'sent')
                    ? 'Terkirim ✓'
                    : `${questionFeedbacks.length} Antrean`}
                </span>
              )}
            </button>
          )}
        </div>

        {showNoteBox && (
          <div className="space-y-2 pt-1">
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Tulis jembatan keledai atau catatan klinis pribadimu..."
              className={`w-full rounded-xl border p-2.5 text-xs focus:border-cyan-500 focus:outline-none ${
                dark ? 'border-slate-700 bg-slate-950 text-slate-100' : 'border-slate-300 bg-slate-50 text-slate-900'
              }`}
              rows={2}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNoteBox(false)}
                className={`rounded-lg px-3 py-1 text-xs ${dark ? 'text-slate-400' : 'text-slate-600'}`}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveNote(noteDraft);
                  setShowNoteBox(false);
                }}
                className="rounded-lg bg-cyan-600 px-3 py-1 text-xs font-bold text-white"
              >
                Simpan Catatan
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Active Recall SRS Buttons (4-button interval preview, no auto-skip) */}
      {mode !== 'cbt' && (
        <div className={`border-t pt-3 ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
          <p className={`mb-2 text-[11px] font-semibold ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
            Jadwalkan Ulang Memori (Active Recall SRS):
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { key: 'again', label: 'Lagi', days: srsPreview.again, activeCls: 'border-rose-500 bg-rose-500/25 ring-2 ring-rose-500/40', idleCls: 'border-rose-500/30 bg-rose-500/10', textDark: 'text-rose-200', textLight: 'text-rose-800' },
                { key: 'hard', label: 'Sulit', days: srsPreview.hard, activeCls: 'border-amber-500 bg-amber-500/25 ring-2 ring-amber-500/40', idleCls: 'border-amber-500/30 bg-amber-500/10', textDark: 'text-amber-200', textLight: 'text-amber-900' },
                { key: 'good', label: 'Bisa', days: srsPreview.good, activeCls: 'border-cyan-500 bg-cyan-500/25 ring-2 ring-cyan-500/40', idleCls: 'border-cyan-500/30 bg-cyan-500/10', textDark: 'text-cyan-200', textLight: 'text-cyan-900' },
                { key: 'easy', label: 'Mudah', days: srsPreview.easy, activeCls: 'border-emerald-500 bg-emerald-500/25 ring-2 ring-emerald-500/40', idleCls: 'border-emerald-500/30 bg-emerald-500/10', textDark: 'text-emerald-200', textLight: 'text-emerald-900' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => onRate(btn.key)}
                className={`flex flex-col items-center rounded-xl border py-2 px-1 text-xs font-bold transition ${
                  rated === btn.key ? btn.activeCls : btn.idleCls
                } ${dark ? btn.textDark : btn.textLight}`}
              >
                <span>{btn.label}</span>
                <span className="text-[10px] font-semibold opacity-80">{btn.days}h</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
