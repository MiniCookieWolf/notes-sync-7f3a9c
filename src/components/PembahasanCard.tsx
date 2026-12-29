import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  MessageSquarePlus,
  MessageSquareWarning,
  Play,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { buildQuestionMindflow } from '../lib/mindflow';
import { previewSRSIntervals, type SRSRating } from '../lib/srs';
import { ResponsiveTable, parseMarkdownTableBlock } from './ResponsiveTable';
import { StructuredSlideSection } from './StructuredSlideSection';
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
  isHidden?: boolean;
  onRate: (rating: SRSRating) => void;
  onSaveNote: (note: string) => void;
  onZoomImage: (url: string) => void;
  onOpenResource?: (target: StudyResourceTarget) => void;
  onOpenFeedback?: () => void;
  onToggleHide?: () => void;
}

/** Safe React inline markdown renderer (**bold**, *italic*) without dangerouslySetInnerHTML. */
function renderInlineMarkdown(text: string): ReactNode {
  const raw = text || '';
  if (!raw.includes('*')) return raw;
  const parts: ReactNode[] = [];
  const tokenRx = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let k = 0;
  while ((match = tokenRx.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      parts.push(raw.slice(lastIdx, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      parts.push(
        <strong key={`md-${k++}`} className="font-extrabold">
          {tok.slice(2, -2)}
        </strong>
      );
    } else if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      parts.push(
        <em key={`md-${k++}`} className="italic">
          {tok.slice(1, -1)}
        </em>
      );
    } else {
      parts.push(tok);
    }
    lastIdx = match.index + tok.length;
  }
  if (lastIdx < raw.length) {
    parts.push(raw.slice(lastIdx));
  }
  return parts.length > 0 ? parts : raw;
}

const LEAD_PHRASES = [
  'Alasan jawaban benar:',
  'Jawaban benar:',
  'Diagnosis:',
  'Diagnosis/Konsep:',
  'Teori/algoritma:',
  'Teori:',
  'Langkah:',
  'Mekanisme:',
  'Patofisiologi:',
  'Tatalaksana:',
  'Terapi:',
  'Gold standard:',
  'Pemeriksaan penunjang:',
  'Klasifikasi:',
  'Rasional:',
  'Kesimpulan:',
  'Kata kunci:',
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
        className={`pt-1 text-[11px] font-extrabold uppercase tracking-wider ${
          dark ? 'text-emerald-300' : 'text-emerald-800'
        }`}
      >
        {renderInlineMarkdown(clean)}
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
            {renderInlineMarkdown(clean.slice(colonIdx + 1))}
          </>
        ) : (
          renderInlineMarkdown(clean)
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

function normalizeBulletLines(text: string): string[] {
  const raw = (text || '').split('\n').map((l) => l.trim());
  const out: string[] = [];
  let pendingBullet = false;
  for (const line of raw) {
    if (!line) continue;
    if (/^[•●▪◦■‣]+$/.test(line)) {
      pendingBullet = true;
      continue;
    }
    const clean = line.replace(/^[●▪◦■‣]\s*/, '• ');
    if (pendingBullet) {
      out.push(clean.startsWith('•') ? clean : `• ${clean}`);
      pendingBullet = false;
    } else {
      out.push(clean);
    }
  }
  return out;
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
  isHidden = false,
  onRate,
  onSaveNote,
  onZoomImage,
  onOpenResource,
  onOpenFeedback,
  onToggleHide,
}: PembahasanCardProps) {
  const [showNoteBox, setShowNoteBox] = useState(false);
  const [noteDraft, setNoteDraft] = useState(savedNote);
  const [playingVideos, setPlayingVideos] = useState<Record<string, boolean>>({});

  const base = import.meta.env.BASE_URL;
  const mindflow = buildQuestionMindflow(q, chosen || null, classificationsMap, studySubtopic, topic);
  const { whyAnswer, whyOthersWrong } = mindflow;

  const isCorrect = !whyAnswer.keyUncertain ? chosen === q.answer : rated !== 'again';
  const srsPreview = previewSRSIntervals(srsSnapshot, q.id, q.specialty, isCorrect);

  const rationaleLines = mergeWrappedLines(normalizeBulletLines(q.rationale || ''));

  const shownClassHeadings = new Set(whyAnswer.theoryConcepts.map((c) => c.card.heading.toLowerCase()));
  const extraSlideSections = (q.materiSections || [])
    .filter((sec) => !shownClassHeadings.has((sec.heading || '').toLowerCase()))
    .map((sec) => ({
      ...sec,
      bullets: sec.items?.length || sec.table ? sec.bullets || [] : mergeWrappedLines(sec.bullets || []),
    }));

  const topicSections = (topic?.sections || []).map((sec) => ({
    ...sec,
    bullets: sec.items?.length || sec.table ? sec.bullets || [] : mergeWrappedLines(sec.bullets || []),
  }));

  const allMnemonics = Array.from(
    new Set([...(q.mnemonics || []), ...(topic?.mnemonics || [])])
  ).slice(0, 6);

  // Build deduplicated Theory Images gallery (Seksi 5, max 4 items)
  interface GalleryEntry {
    url: string;
    caption: string;
    source: string;
    skdi?: string;
    width?: number;
    height?: number;
  }
  const galleryMap = new Map<string, GalleryEntry>();
  const resolveSrc = (rel: string) => `${base}${rel.replace(/^\/+/, '')}`;

  if (q.theoryImages && q.theoryImages.length > 0) {
    for (const ti of q.theoryImages) {
      const url = resolveSrc(ti.src);
      if (!galleryMap.has(url)) {
        galleryMap.set(url, {
          url,
          caption: ti.caption || topic?.title || 'Ilustrasi Pembahasan',
          source: ti.source || `${q.sourceProvider || 'Mediko'} — ${q.sourceFile}`,
          skdi: ti.skdi,
          width: ti.width,
          height: ti.height,
        });
      }
      if (galleryMap.size >= 4) break;
    }
  } else {
    for (const ei of q.explanationImages || []) {
      const url = resolveSrc(ei);
      if (!galleryMap.has(url)) {
        galleryMap.set(url, {
          url,
          caption: topic?.title || q.materiSections?.[0]?.heading || 'Ilustrasi Pembahasan',
          source: `${q.sourceProvider || 'Mediko'} — ${q.sourceFile}`,
        });
      }
      if (galleryMap.size >= 4) break;
    }
    if (galleryMap.size < 4 && topic?.slideImages?.length) {
      for (const si of topic.slideImages) {
        const url = resolveSrc(si);
        if (!galleryMap.has(url)) {
          galleryMap.set(url, {
            url,
            caption: topic.title,
            source: topic.sourceFile ? `Mediko — ${topic.sourceFile}` : 'Mediko',
            skdi: topic.skdi,
          });
        }
        if (galleryMap.size >= 4) break;
      }
    }
  }
  const galleryImages = Array.from(galleryMap.values());

  // Videos sorted by verified exact_timestamp first, then highest overlapWords, max 2 (Seksi 6)
  const videoPriority = (v: (typeof q.videos)[number]) =>
    v.verified ? 0 : v.matchType === 'exact_timestamp' ? 1 : v.matchType === 'topic_timestamp' ? 2 : 3;
  const topVideos = [...(q.videos || [])]
    .sort((a, b) => videoPriority(a) - videoPriority(b) || (b.overlapWords || 0) - (a.overlapWords || 0))
    .slice(0, 2);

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

  // Honest verification badges (v2.3.0)
  const isVerifiedClinical = q.factCheck?.status === 'verified_clinical';
  const isOcr = Boolean((q.flags || []).includes('teks_ocr'));
  const originBadge = isVerifiedClinical
    ? { label: '✓ Direview Klinis', tone: 'emerald' as const }
    : isOcr
      ? { label: 'Hasil OCR — perlu verifikasi', tone: 'amber' as const }
      : !q.explanationVerified
        ? q.explanationOrigin === 'ai'
          ? { label: '✨ Penjelasan AI — belum diverifikasi', tone: 'amber' as const }
          : { label: 'Pembahasan belum diverifikasi', tone: 'slate' as const }
        : null;

  const materiSummaryText = whyAnswer.materiSummary || '';
  const showMateriSummary =
    Boolean(materiSummaryText) &&
    extraSlideSections.length === 0 &&
    !topicSections.some((sec) =>
      (sec.bullets || []).some((b) => b.toLowerCase().includes(materiSummaryText.slice(0, 28).toLowerCase()))
    );
  const shortMateriCount =
    extraSlideSections.length +
    topicSections.length +
    (showMateriSummary ? 1 : 0);

  const hasShortMateri =
    shortMateriCount > 0 || allMnemonics.length > 0;

  const hasConclusion =
    Boolean(q.explanationParagraphs && q.explanationParagraphs.length > 0) ||
    rationaleLines.length > 0 ||
    Boolean(whyAnswer.conclusionText);

  return (
    <section
      className={`space-y-4 rounded-3xl border p-4 shadow-sm ${
        dark ? 'border-slate-800 bg-slate-900/95 text-slate-100' : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      {/* Quarantine Warning Banner inside PembahasanCard */}
      {q.activeForQuiz === false && (
        <div
          role="alert"
          className={`flex items-start gap-2 rounded-2xl border p-3 text-xs leading-relaxed ${
            dark
              ? 'border-rose-500/50 bg-rose-950/35 text-rose-100'
              : 'border-rose-300 bg-rose-50 text-rose-950'
          }`}
        >
          <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? 'text-rose-300' : 'text-rose-700'}`} />
          <span>
            <strong>
              ⚠️ Soal ini sedang dikarantina / diperbaiki
              {q.quarantineReason ? ` (${q.quarantineReason})` : ''}
            </strong>{' '}
            — jangan dijadikan acuan ujian.
          </span>
        </div>
      )}

      {/* Top Meta Bar: Origin/Review corner badge + SKDI + Focus */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {skdiBadge && (
            <span
              className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                dark ? 'bg-cyan-500/15 text-cyan-300' : 'bg-cyan-50 text-cyan-800 border border-cyan-200'
              }`}
            >
              SKDI {skdiBadge}
            </span>
          )}
          <span
            className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
              dark ? 'bg-sky-950 text-sky-300 border border-sky-700/60' : 'bg-sky-50 text-sky-800 border border-sky-200'
            }`}
          >
            Fokus: {whyAnswer.focusLabel}
          </span>
        </div>

        {originBadge && (
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
              originBadge.tone === 'emerald'
                ? dark
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                : originBadge.tone === 'amber'
                  ? dark
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/35'
                    : 'bg-amber-50 text-amber-900 border border-amber-300'
                  : dark
                    ? 'bg-slate-800 text-slate-300 border border-slate-700'
                    : 'bg-slate-100 text-slate-700 border border-slate-300'
            }`}
          >
            {originBadge.tone === 'emerald' && <ShieldCheck className="h-3 w-3 shrink-0" />}
            {originBadge.label}
          </span>
        )}
      </div>

      {/* === SEKSI 1: JAWABAN === */}
      {whyAnswer.keyUncertain ? (
        <div
          className={`space-y-2 rounded-2xl border p-3.5 ${
            dark ? 'border-amber-500/40 bg-amber-500/10 text-amber-100' : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold">
              <AlertTriangle className={`h-4 w-4 shrink-0 ${dark ? 'text-amber-300' : 'text-amber-700'}`} />
              <span>⚠️ Kunci belum pasti</span>
            </span>
            {chosen && (
              <span
                className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                  dark ? 'bg-slate-800 text-slate-200' : 'bg-white text-slate-800 border border-amber-200'
                }`}
              >
                Jawabanmu: {chosen}
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed">
            Kunci pada sumber tidak lengkap atau bertentangan dengan pembahasan materi. Setiap opsi dibahas secara netral di bawah
            {mode !== 'cbt' ? ' — nilai sendiri jawabanmu lewat tombol Active Recall SRS.' : '.'}
          </p>
        </div>
      ) : (
        <div
          className={`rounded-2xl border p-3.5 ${
            isCorrect
              ? dark
                ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-100'
                : 'border-emerald-200 bg-emerald-50/85 text-emerald-950'
              : dark
                ? 'border-emerald-700/60 bg-emerald-950/25 text-emerald-100'
                : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <CheckCircle2 className={`mt-0.5 h-5 w-5 shrink-0 ${dark ? 'text-emerald-400' : 'text-emerald-600'}`} />
              <p className="text-sm font-bold leading-snug">
                Jawabannya adalah{' '}
                <span className="font-extrabold">
                  {whyAnswer.answerKey}. {whyAnswer.answerText}.
                </span>{' '}
                ✅
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {whyAnswer.keyInferred && (
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    dark ? 'bg-amber-500/20 text-amber-200' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  kunci disimpulkan
                </span>
              )}
              {chosen && chosen !== q.answer && (
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                    dark ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35' : 'bg-rose-100 text-rose-800 border border-rose-200'
                  }`}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Jawabanmu: {chosen}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* === DIAGNOSIS KASUS & LINK ENSIKLOPEDIA PENYAKIT (SUB-WINDOW) === */}
      {(whyAnswer.diagnosis || studySubtopic) && (
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border p-3.5 ${
            dark
              ? 'border-teal-700/60 bg-teal-950/35 text-teal-50'
              : 'border-teal-200 bg-teal-50/90 text-teal-950'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                dark ? 'bg-teal-900/90 text-teal-300' : 'bg-teal-100 text-teal-800'
              }`}
            >
              <Stethoscope className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className={`text-[10px] font-extrabold uppercase tracking-wider ${
                  dark ? 'text-teal-300' : 'text-teal-800'
                }`}
              >
                {whyAnswer.diagnosis ? 'Diagnosis Kasus' : 'Topik Materi Terkait'}
              </p>
              <p className="text-sm font-extrabold leading-snug">
                {whyAnswer.diagnosis || studySubtopic?.title}
              </p>
              {whyAnswer.diagnosis &&
                studySubtopic &&
                studySubtopic.title.toLowerCase() !== whyAnswer.diagnosis.toLowerCase() && (
                  <p className={`text-[11px] mt-0.5 ${dark ? 'text-teal-200/80' : 'text-teal-800/85'}`}>
                    Materi lengkap: {studySubtopic.title}
                    {studySubtopic.skdi ? ` (SKDI ${studySubtopic.skdi})` : ''}
                  </p>
                )}
            </div>
          </div>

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
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors shadow-sm ${
                dark
                  ? 'bg-teal-600 text-white hover:bg-teal-500'
                  : 'bg-teal-700 text-white hover:bg-teal-800'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>Buka Materi Penyakit Lengkap</span>
            </button>
          )}
        </div>
      )}

      {/* === SEKSI 2: 🔑 Clue di soal (sembunyikan bila kosong) === */}
      {whyAnswer.clues.length > 0 && (
        <div
          className={`space-y-2 rounded-2xl border p-3.5 ${
            dark ? 'border-amber-500/25 bg-amber-950/15' : 'border-amber-200/80 bg-amber-50/50'
          }`}
        >
          <h3 className={`text-xs font-extrabold tracking-wide ${dark ? 'text-amber-300' : 'text-amber-900'}`}>
            🔑 Clue di soal:
          </h3>
          <ul className={`list-disc pl-5 space-y-1 text-xs leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
            {whyAnswer.clues.map((clue, idx) => (
              <li key={idx}>{renderInlineMarkdown(clue)}</li>
            ))}
          </ul>
        </div>
      )}

      {/* === SEKSI 3: 📌 Pembahasan === */}
      {(hasConclusion || whyAnswer.theoryConcepts.length > 0 || allRelatedSubtopics.length > 0 || hasShortMateri) && (
        <div
          className={`space-y-3 rounded-2xl border p-3.5 ${
            dark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`text-xs font-extrabold tracking-wide ${dark ? 'text-emerald-300' : 'text-emerald-900'}`}>
              📌 Pembahasan:
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                dark ? 'bg-slate-800 text-slate-300' : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {whyAnswer.sourceLabel}
            </span>
          </div>

          {q.explanationParagraphs && q.explanationParagraphs.length > 0 ? (
            <div className={`space-y-2.5 text-xs leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
              {q.explanationParagraphs.map((para, pIdx) => {
                const isSummaryPara = para.trim().toLowerCase().startsWith('nah, pada soal ini');
                const blocks = parseMarkdownTableBlock(para);
                return (
                  <div
                    key={pIdx}
                    className={
                      isSummaryPara
                        ? `space-y-2 rounded-xl border p-2.5 font-medium ${
                            dark ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-100' : 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                          }`
                        : 'space-y-2'
                    }
                  >
                    {blocks.map((blk, bIdx) =>
                      blk.kind === 'table' ? (
                        <ResponsiveTable key={bIdx} table={blk.table} dark={dark} compact />
                      ) : (
                        <p key={bIdx} className="whitespace-pre-line">
                          {renderInlineMarkdown(blk.text)}
                        </p>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          ) : whyAnswer.isOfficialMultiLine && rationaleLines.length > 0 ? (
            <div className="space-y-1.5">
              {rationaleLines.map((ln, i) => renderFormattedLine(ln, i, dark))}
              {whyAnswer.extraNote && (
                <p
                  className={`pt-1.5 text-xs leading-relaxed border-t ${
                    dark ? 'border-slate-800 text-emerald-200' : 'border-slate-200 text-emerald-900'
                  }`}
                >
                  {renderInlineMarkdown(whyAnswer.extraNote)}
                </p>
              )}
            </div>
          ) : (
            <p className={`text-xs leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
              {renderInlineMarkdown(whyAnswer.conclusionText)}
            </p>
          )}

          {/* Clickable Curated Classification Tables */}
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
                    <p className={`mt-0.5 text-[11px] leading-snug ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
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
                    {preview.card.tables && preview.card.tables.length > 0
                      ? 'Tabel Lengkap'
                      : `Tabel (${preview.card.bullets.length} poin)`}
                  </button>
                )}
              </div>

              {preview.card.tables && preview.card.tables.length > 0 ? (
                <div className="space-y-2.5">
                  {preview.card.tables.map((tbl, ti) => (
                    <ResponsiveTable
                      key={ti}
                      table={tbl}
                      dark={dark}
                      highlightQuery={whyAnswer.answerText}
                      compact
                      maxRows={tbl.rows.length > 9 ? 6 : undefined}
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-1">
                  {preview.matchedBullets.map((b, bi) => (
                    <div
                      key={bi}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs leading-relaxed ${
                        dark
                          ? 'border-emerald-700/50 bg-emerald-950/40 text-emerald-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      }`}
                    >
                      {b}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Clickable Study Subtopic + Related Resource Chips */}
          {(allRelatedSubtopics.length > 0 || topic) && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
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
                    {i === 0 ? `Materi: ${sub.title}` : `Terkait: ${sub.title}`}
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
                  Slide: {topic.title}
                </button>
              )}
            </div>
          )}

          {/* Collapsible "Materi singkat" & Mnemonics (no heading inside summary) */}
          {hasShortMateri && (
            <details
              className={`rounded-xl border ${
                dark ? 'border-cyan-500/25 bg-cyan-950/15' : 'border-cyan-200 bg-cyan-50/50'
              }`}
            >
              <summary
                className={`flex w-full cursor-pointer select-none items-center justify-between p-3 text-[11px] font-extrabold uppercase tracking-wider list-none ${
                  dark ? 'text-cyan-300' : 'text-cyan-800'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" />
                  {shortMateriCount > 0
                    ? `Materi singkat (${shortMateriCount} bagian)`
                    : 'Jembatan keledai / Mnemonic'}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0" />
              </summary>

              <div className="space-y-3 px-3 pb-3">
                {allMnemonics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {allMnemonics.map((mn, i) => (
                      <span
                        key={i}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                          dark ? 'bg-amber-500/20 text-amber-200' : 'bg-amber-100 text-amber-950'
                        }`}
                      >
                        <Sparkles className="h-3 w-3 shrink-0" />
                        {mn}
                      </span>
                    ))}
                  </div>
                )}

                {showMateriSummary && (
                  <div
                    className={`rounded-xl border p-2.5 text-xs leading-relaxed whitespace-pre-line ${
                      dark
                        ? 'border-cyan-500/25 bg-slate-900/70 text-slate-200'
                        : 'border-cyan-200 bg-white text-slate-800'
                    }`}
                  >
                    {renderInlineMarkdown(materiSummaryText)}
                  </div>
                )}

                {extraSlideSections.map((sec, sIdx) => (
                  <StructuredSlideSection
                    key={`qsec-${sIdx}`}
                    section={sec}
                    dark={dark}
                    accent="cyan"
                  />
                ))}

                {topicSections.map((sec, tIdx) => (
                  <StructuredSlideSection
                    key={`tsec-${tIdx}`}
                    section={sec}
                    dark={dark}
                    accent="emerald"
                  />
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* === SEKSI 4: 🙅🏻‍♀️ Kenapa pilihan lainnya kurang tepat? (Semua opsi A–E) === */}
      {whyOthersWrong.allOptionsBreakdown.length > 0 && (
        <div
          className={`space-y-2.5 rounded-2xl border p-3.5 ${
            dark ? 'border-slate-700/80 bg-slate-950/60' : 'border-slate-200 bg-slate-50/90'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`text-xs font-extrabold tracking-wide ${dark ? 'text-slate-100' : 'text-slate-900'}`}>
              🙅🏻‍♀️ Kenapa pilihan lainnya kurang tepat?
            </h3>
            {whyAnswer.keyUncertain && (
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                  dark ? 'bg-amber-500/20 text-amber-200' : 'bg-amber-100 text-amber-900'
                }`}
              >
                Evaluasi netral tiap opsi
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            {whyOthersWrong.allOptionsBreakdown.map((item) => {
              const isWrongChosen = item.isChosen && !item.isCorrect && !whyAnswer.keyUncertain;
              return (
                <div
                  key={item.letter}
                  className={`rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                    item.isCorrect
                      ? dark
                        ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-100'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-950'
                      : isWrongChosen
                        ? dark
                          ? 'border-rose-500/45 bg-rose-950/25 text-rose-100'
                          : 'border-rose-300 bg-rose-50 text-rose-950'
                        : dark
                          ? 'border-slate-800 bg-slate-900/80 text-slate-200'
                          : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-1.5">
                    <p className="flex-1 min-w-0">
                      <strong className="font-extrabold">
                        {item.letter}. {item.text}
                        {item.rationale ? ':' : ''}
                      </strong>{' '}
                      {item.rationale && <span>{renderInlineMarkdown(item.rationale)}</span>}
                      {item.isCorrect && <span className="ml-1">✅</span>}
                    </p>
                    {isWrongChosen && (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                          dark ? 'bg-rose-900 text-rose-100' : 'bg-rose-200 text-rose-900'
                        }`}
                      >
                        Jawabanmu
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {whyOthersWrong.wrongOptions.length === 0 && (
            <p
              className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                dark
                  ? 'border-slate-800 bg-slate-900/60 text-slate-400'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              Penjelasan alasan masing-masing opsi pengecoh belum tersedia untuk soal ini.
            </p>
          )}

          {whyOthersWrong.pitfalls.length > 0 && (
            <div
              className={`rounded-xl border p-3 space-y-1 text-xs leading-relaxed ${
                dark ? 'border-amber-600/40 bg-amber-950/30 text-amber-100' : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <div
                className={`flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider ${
                  dark ? 'text-amber-300' : 'text-amber-800'
                }`}
              >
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

      {/* === SEKSI 5: 🖼️ Gambar teori (sembunyikan bila kosong) === */}
      {galleryImages.length > 0 && (
        <div className="space-y-2">
          <h3
            className={`flex items-center gap-1.5 text-xs font-extrabold tracking-wide ${
              dark ? 'text-violet-300' : 'text-violet-900'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            🖼️ Gambar teori ({galleryImages.length})
          </h3>
          <div className="flex gap-2.5 overflow-x-auto pb-1.5 snap-x max-w-full">
            {galleryImages.map((img, idx) => (
              <button
                key={`${img.url}-${idx}`}
                type="button"
                onClick={() => onZoomImage(img.url)}
                className={`group flex w-60 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border text-left transition ${
                  dark ? 'border-slate-700/80 bg-slate-950/70 hover:border-violet-500/60' : 'border-slate-200 bg-slate-50 hover:border-violet-400'
                }`}
              >
                <div className={`relative aspect-[16/10] w-full overflow-hidden ${dark ? 'bg-black/40' : 'bg-white'}`}>
                  <img
                    src={img.url}
                    alt={img.caption || `Gambar teori ${idx + 1}`}
                    width={img.width || 480}
                    height={img.height || 300}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-contain"
                  />
                  <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    <ZoomIn className="h-3 w-3" /> Zoom
                  </span>
                </div>
                <div className="space-y-0.5 p-2.5">
                  <p className={`text-[11px] font-bold line-clamp-2 ${dark ? 'text-slate-100' : 'text-slate-900'}`}>
                    {img.caption}
                  </p>
                  <p className={`text-[10px] line-clamp-2 ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {img.source}
                    {img.skdi ? ` · SKDI ${img.skdi}` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* === SEKSI 6: 🎬 Video terkait (Facade click-to-play + Buka di YouTube, sembunyikan bila kosong) === */}
      {topVideos.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <h3
            className={`flex items-center gap-1.5 text-xs font-extrabold tracking-wide ${
              dark ? 'text-rose-300' : 'text-rose-900'
            }`}
          >
            <PlayCircle className="h-3.5 w-3.5" />
            🎬 Video terkait ({topVideos.length})
          </h3>
          <div className="space-y-3">
            {topVideos.map((v, vi) => {
              const playerKey = `${q.id}-${v.videoId}-${vi}`;
              const isPlaying = Boolean(playingVideos[playerKey]);
              const watchUrl = v.url || `https://www.youtube.com/watch?v=${v.videoId}&t=${v.startSec}s`;
              const isVerifiedVideo = v.verified === true;
              const matchLabel = isVerifiedVideo
                ? 'Pas di topik ini'
                : v.matchType === 'topic_timestamp' || v.matchType === 'exact_timestamp'
                  ? 'Video terkait (perlu verifikasi)'
                  : 'Video bidang (umum)';

              return (
                <div
                  key={playerKey}
                  className={`overflow-hidden rounded-2xl border ${
                    dark ? 'border-rose-500/30 bg-rose-950/15' : 'border-rose-200 bg-rose-50/40'
                  }`}
                >
                  <div className="relative aspect-video w-full bg-black">
                    {isPlaying ? (
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${v.videoId}?start=${v.startSec}&rel=0&autoplay=1`}
                        title={v.title}
                        loading="lazy"
                        allow="encrypted-media; picture-in-picture; fullscreen"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlayingVideos((prev) => ({ ...prev, [playerKey]: true }))}
                        aria-label={`Putar video ${v.title} mulai di ${v.timestamp}`}
                        className="group relative h-full w-full cursor-pointer overflow-hidden text-left"
                      >
                        <img
                          src={`https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`}
                          alt={v.title}
                          width={480}
                          height={360}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 transition-colors group-hover:bg-black/45">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg">
                            <Play className="ml-0.5 h-6 w-6 fill-current" />
                          </span>
                          <span className="mt-2 rounded-full bg-black/75 px-3 py-1 text-[11px] font-extrabold text-white">
                            Putar dari {v.timestamp}
                          </span>
                        </div>
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5 p-3">
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs font-extrabold ${dark ? 'text-rose-100' : 'text-rose-950'}`}>
                          {v.title}
                        </p>
                        <p className={`text-[11px] ${dark ? 'text-rose-300/80' : 'text-rose-800/80'}`}>
                          {v.playlist} · mulai di {v.timestamp}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 self-start rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isVerifiedVideo
                            ? dark
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-emerald-100 text-emerald-800'
                            : dark
                              ? 'bg-slate-800 text-slate-300'
                              : 'bg-white text-slate-700 border border-slate-200'
                        }`}
                      >
                        {matchLabel}
                      </span>
                    </div>

                    {v.snippet && (
                      <p className={`text-[11px] italic line-clamp-2 ${dark ? 'text-slate-300/90' : 'text-slate-700'}`}>
                        &ldquo;{v.snippet}&rdquo;
                      </p>
                    )}

                    <div className="pt-0.5">
                      <a
                        href={watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          dark
                            ? 'bg-rose-600 text-white hover:bg-rose-500'
                            : 'bg-rose-600 text-white hover:bg-rose-700'
                        }`}
                      >
                        Buka di YouTube ↗
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === SEKSI 7: 📚 Referensi & Review Klinis (sembunyikan bila kosong) === */}
      {((q.references && q.references.length > 0) || q.factCheck) && (
        <div
          className={`space-y-2 rounded-2xl border p-3.5 ${
            dark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <h3 className={`text-xs font-extrabold tracking-wide ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
            📚 Referensi
          </h3>
          {q.references && q.references.length > 0 && (
            <ul className={`list-disc pl-5 space-y-0.5 text-[11px] leading-relaxed ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
              {q.references.map((ref, idx) => (
                <li key={idx}>{ref}</li>
              ))}
            </ul>
          )}
          {q.factCheck && (
            <div
              className={`rounded-xl border p-2.5 text-[11px] leading-relaxed space-y-0.5 ${
                q.factCheck.status === 'verified_clinical'
                  ? dark
                    ? 'border-emerald-500/30 bg-emerald-950/25 text-emerald-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : dark
                    ? 'border-slate-700 bg-slate-900/70 text-slate-200'
                    : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              <p className="font-extrabold">
                {q.factCheck.status === 'verified_clinical'
                  ? '✓ Status Review: Direview Klinis'
                  : q.factCheck.status === 'quarantined'
                    ? '⚠️ Status Review: Dikarantina'
                    : 'Status Review: Perlu Verifikasi'}
              </p>
              {q.factCheck.guidelineSource && (
                <p>
                  <span className="opacity-80">Guideline:</span>{' '}
                  <strong>
                    {q.factCheck.guidelineSource}
                    {q.factCheck.guidelineYear ? ` (${q.factCheck.guidelineYear})` : ''}
                  </strong>
                </p>
              )}
              {(q.factCheck.reviewedBy || q.factCheck.reviewedAt) && (
                <p className="opacity-85">
                  {q.factCheck.reviewedBy ? `Reviewer: ${q.factCheck.reviewedBy}` : ''}
                  {q.factCheck.reviewedBy && q.factCheck.reviewedAt ? ' • ' : ''}
                  {q.factCheck.reviewedAt || ''}
                </p>
              )}
              {q.factCheck.notes && <p className="opacity-90">{q.factCheck.notes}</p>}
            </div>
          )}
        </div>
      )}

      <p className={`text-[10px] font-mono break-all ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
        Kode: {q.id} • Penyedia: {q.sourceProvider || 'Mediko'} • Sumber: {q.sourceFile}
        {q.asalSoal ? ` • Recall: ${q.asalSoal}` : ''}
      </p>

      {/* Catatan Pribadi, Sembunyikan Soal & Feedback Pembahasan */}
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

          <div className="flex flex-wrap items-center gap-1.5">
            {onToggleHide && (
              <button
                type="button"
                onClick={onToggleHide}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  isHidden
                    ? dark
                      ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                      : 'border-cyan-300 bg-cyan-50 text-cyan-900 hover:bg-cyan-100'
                    : dark
                      ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                      : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {isHidden ? (
                  <>
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <span>Batalkan sembunyi</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    <span>Sembunyikan soal</span>
                  </>
                )}
              </button>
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

      {/* Active Recall SRS Buttons */}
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
