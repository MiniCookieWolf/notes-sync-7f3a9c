import { useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  MessageSquarePlus,
  PlayCircle,
  Sparkles,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { previewSRSIntervals, type SRSRating } from '../lib/srs';
import type { Question, SRSRecord, TopicDetail } from '../lib/types';

interface PembahasanCardProps {
  q: Question;
  chosen: string;
  topic?: TopicDetail | null;
  dark: boolean;
  mode: 'practice' | 'cbt' | 'review';
  rated?: SRSRating;
  srsSnapshot?: SRSRecord;
  savedNote: string;
  onRate: (rating: SRSRating) => void;
  onSaveNote: (note: string) => void;
  onZoomImage: (url: string) => void;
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

function renderFormattedLine(raw: string, idx: number) {
  const clean = raw.replace(/^•\s*/, '').trim();
  if (!clean) return null;

  // Highlight known clinical lead-ins or `Label:` prefixes
  const colonIdx = clean.indexOf(':');
  const hasLead =
    LEAD_PHRASES.some((p) => clean.toLowerCase().startsWith(p.toLowerCase())) ||
    (colonIdx > 2 && colonIdx <= 28 && !clean.slice(0, colonIdx).includes('. '));

  if (clean.endsWith(':')) {
    return (
      <p key={idx} className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400 pt-1">
        {clean}
      </p>
    );
  }

  return (
    <div key={idx} className="flex items-start gap-2 text-xs leading-relaxed">
      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
      <p className="flex-1">
        {hasLead && colonIdx > 0 ? (
          <>
            <strong className="font-bold text-emerald-300">{clean.slice(0, colonIdx + 1)}</strong>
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
  dark,
  mode,
  rated,
  srsSnapshot,
  savedNote,
  onRate,
  onSaveNote,
  onZoomImage,
}: PembahasanCardProps) {
  const [showNoteBox, setShowNoteBox] = useState(false);
  const [noteDraft, setNoteDraft] = useState(savedNote);
  const [showTopicExpanded, setShowTopicExpanded] = useState(true);

  const base = import.meta.env.BASE_URL;
  const isCorrect = q.answerVerified ? chosen === q.answer : rated !== 'again';
  const srsPreview = previewSRSIntervals(srsSnapshot, q.id, q.specialty, isCorrect);
  const rationaleLines = mergeWrappedLines(
    (q.rationale || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
  );

  const hasOptionRationales = q.optionRationales && Object.keys(q.optionRationales).length > 0;
  const slideSections = (q.materiSections || []).map((sec) => ({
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
    slideSections.find((s) => s.skdi)?.skdi || topic?.skdi || '';

  return (
    <section
      className={`space-y-4 rounded-3xl border p-4 shadow-sm ${
        dark ? 'border-slate-800 bg-slate-900/95' : 'border-slate-200 bg-white'
      }`}
    >
      {/* 1. Result Banner + Key + SKDI */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b pb-3 ${dark ? 'border-slate-800/70' : 'border-slate-200'}`}>
        <div className="flex items-center gap-2">
          {q.answerVerified ? (
            isCorrect ? (
              <span className={`inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-1 text-xs font-extrabold ${dark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                <CheckCircle2 className="h-4 w-4" /> Benar • Kunci {q.answer}
              </span>
            ) : (
              <span className={`inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1 text-xs font-extrabold ${dark ? 'text-rose-300' : 'text-rose-700'}`}>
                <XCircle className="h-4 w-4" /> Jawabanmu {chosen || '-'} • Kunci {q.answer}
              </span>
            )
          ) : (
            <span className={`inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 py-1 text-xs font-extrabold ${dark ? 'text-amber-300' : 'text-amber-800'}`}>
              <BookOpenCheck className="h-4 w-4" /> Soal Tanpa Kunci Resmi
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {skdiBadge && (
            <span className={`rounded-lg bg-cyan-500/15 px-2 py-0.5 text-[11px] font-extrabold ${dark ? 'text-cyan-300' : 'text-cyan-700'}`}>
              SKDI {skdiBadge}
            </span>
          )}
        </div>
      </div>

      {/* BUG-S03: Notice for unverified questions */}
      {!q.answerVerified && mode !== 'cbt' && (
        <div
          className={`rounded-2xl border p-3 text-xs leading-relaxed ${
            dark ? 'border-amber-500/30 bg-amber-500/10 text-amber-200' : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          Soal ini belum memiliki kunci resmi dari sumbernya. Simak video/pembahasan lalu <strong>nilai sendiri jawabanmu</strong> di bawah (<em>Lagi</em> = salah, <em>Sulit / Bisa / Mudah</em> = benar).
        </div>
      )}

      {/* BUG-P05: Highlight why user's wrong choice differs from correct key */}
      {q.answerVerified && chosen && chosen !== q.answer && (
        <div className="space-y-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5">
          <p className={`text-[11px] font-extrabold uppercase tracking-wider ${dark ? 'text-rose-300' : 'text-rose-700'}`}>
            Pilihanmu ({chosen}) vs Kunci ({q.answer})
          </p>
          <div className={`rounded-xl p-2.5 text-xs leading-relaxed ${dark ? 'bg-slate-950/60 text-rose-200' : 'bg-white text-rose-900 border border-rose-200'}`}>
            <span className="font-extrabold">Kamu pilih {chosen}: </span>
            {q.optionRationales?.[chosen] || q.options[chosen]}
          </div>
          <div className={`rounded-xl p-2.5 text-xs leading-relaxed ${dark ? 'bg-emerald-950/50 text-emerald-200 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-900 border border-emerald-200'}`}>
            <span className="font-extrabold">Kunci benar {q.answer}: </span>
            {q.optionRationales?.[q.answer] || q.options[q.answer]}
          </div>
        </div>
      )}

      {/* 2. Inti Pembahasan (Kenapa Jawaban Ini Benar) */}
      {rationaleLines.length > 0 && (
        <div
          className={`space-y-2 rounded-2xl border-l-4 border-emerald-500 p-3.5 ${
            dark ? 'bg-slate-950/70 text-slate-200' : 'bg-emerald-50/70 text-slate-800'
          }`}
        >
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
            Inti Pembahasan
          </p>
          <div className="space-y-1.5">
            {rationaleLines.map((ln, i) => renderFormattedLine(ln, i))}
          </div>
        </div>
      )}

      {/* 3. Analisis Opsi A-E */}
      {hasOptionRationales && (
        <div className="space-y-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Analisis Pilihan A–E
          </p>
          <div className="space-y-1.5">
            {(['A', 'B', 'C', 'D', 'E'] as const)
              .filter((l) => q.optionRationales[l])
              .map((l) => {
                const isKey = q.answer === l;
                return (
                  <div
                    key={l}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                      isKey
                        ? dark
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                          : 'border-emerald-400 bg-emerald-50 text-emerald-950'
                        : dark
                        ? 'border-slate-800 bg-slate-950/50 text-slate-300'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold ${
                        isKey ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-200'
                      }`}
                    >
                      {l}
                    </span>
                    <p className="flex-1">{q.optionRationales[l]}</p>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* 4. Jembatan Keledai / Mnemonic Callout */}
      {allMnemonics.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
            <Sparkles className="h-3.5 w-3.5" /> Jembatan Keledai & Poin Hafalan
          </p>
          <div className="flex flex-wrap gap-1.5">
            {allMnemonics.map((mn, i) => (
              <span
                key={i}
                className={`rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold ${
                  dark ? 'text-amber-200' : 'text-amber-900'
                }`}
              >
                {mn}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 5. Detail Penyakit, Klasifikasi & Ringkasan Slide Mediko */}
      {(slideSections.length > 0 || topic || q.materiSummary) && (
        <div
          className={`rounded-2xl border p-3.5 space-y-3 ${
            dark ? 'border-cyan-500/25 bg-cyan-950/15' : 'border-cyan-200 bg-cyan-50/50'
          }`}
        >
          <button
            type="button"
            onClick={() => setShowTopicExpanded((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className={`flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider ${dark ? 'text-cyan-400' : 'text-cyan-700'}`}>
              <Layers className="h-3.5 w-3.5" />
              {topic ? `Materi & Klasifikasi: ${topic.title}` : 'Klasifikasi & Ringkasan Materi'}
            </span>
            {showTopicExpanded ? (
              <ChevronUp className={`h-4 w-4 ${dark ? 'text-cyan-400' : 'text-cyan-700'}`} />
            ) : (
              <ChevronDown className={`h-4 w-4 ${dark ? 'text-cyan-400' : 'text-cyan-700'}`} />
            )}
          </button>

          {showTopicExpanded && (
            <div className="space-y-3 pt-1">
              {/* Question-level slide sections (Baper / SPend / TO Akbar / Drilling) */}
              {slideSections.map((sec, sIdx) => (
                <div
                  key={`qsec-${sIdx}`}
                  className={`rounded-xl p-3 space-y-1.5 ${
                    dark ? 'bg-slate-950/60' : 'bg-white border border-cyan-100'
                  }`}
                >
                  <p className={`text-xs font-extrabold ${dark ? 'text-cyan-300' : 'text-cyan-800'}`}>{sec.heading}</p>
                  <div className="space-y-1">
                    {sec.bullets.map((b, bi) => (
                      <div key={bi} className={`flex items-start gap-2 text-xs leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
                        <span className={`mt-1.5 h-1 w-1 shrink-0 rounded-full ${dark ? 'bg-cyan-400' : 'bg-cyan-600'}`} />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Linked Disease/Classification Knowledge Card from Nov/Agt Materi */}
              {topic &&
                topicSections.map((sec, tIdx) => (
                  <div
                    key={`tsec-${tIdx}`}
                    className={`rounded-xl p-3 space-y-1.5 ${
                      dark ? 'bg-slate-950/60' : 'bg-white border border-emerald-100'
                    }`}
                  >
                    <p className={`text-xs font-extrabold ${dark ? 'text-emerald-300' : 'text-emerald-800'}`}>{sec.heading}</p>
                    <div className="space-y-1">
                      {sec.bullets.map((b, bi) => (
                        <div key={bi} className={`flex items-start gap-2 text-xs leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
                          <span className={`mt-1.5 h-1 w-1 shrink-0 rounded-full ${dark ? 'bg-emerald-400' : 'bg-emerald-600'}`} />
                          <span>{b}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

              {/* Fallback flat summary if legacy item without sections */}
              {slideSections.length === 0 && !topic && q.materiSummary && (
                <p className={`text-xs leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>{q.materiSummary}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* 6. Gambar / Tabel / Diagram Pembahasan */}
      {visualImages.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-violet-400">
            <ImageIcon className="h-3.5 w-3.5" />
            Diagram, Tabel & Gambar Terkait ({visualImages.length})
          </p>
          <div className={`grid gap-2 ${visualImages.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {visualImages.map((imgSrc, idx) => (
              <div
                key={idx}
                onClick={() => onZoomImage(imgSrc)}
                className="group relative cursor-zoom-in overflow-hidden rounded-2xl border border-slate-700/70 bg-black/30"
              >
                <img
                  src={imgSrc}
                  alt={`Slide pembahasan ${idx + 1}`}
                  className="max-h-56 w-full object-contain"
                />
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <ZoomIn className="h-3 w-3" /> Perbesar
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Video Pembahasan & Timestamp */}
      {q.videos && q.videos.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-400">
            <PlayCircle className="h-3.5 w-3.5" />
            Link Video & Timestamp Pembahasan
          </p>
          {q.videos.map((v, vi) => (
            <a
              key={vi}
              href={v.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 transition hover:bg-rose-500/20 active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-bold truncate ${dark ? 'text-rose-200' : 'text-rose-800'}`}>{v.title}</p>
                  <p className={`text-[10px] truncate ${dark ? 'text-rose-300/75' : 'text-rose-600'}`}>{v.playlist}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white">
                  ▶ {v.timestamp}
                  <ExternalLink className="h-3 w-3" />
                </span>
              </div>
              {v.snippet && (
                <p className={`text-[11px] italic line-clamp-2 ${dark ? 'text-slate-300/90' : 'text-slate-600'}`}>
                  "{v.snippet}"
                </p>
              )}
            </a>
          ))}
        </div>
      )}

      <p className="text-[10px] text-slate-500">Sumber: {q.sourceFile}</p>

      {/* 8. Catatan Pribadi */}
      <div>
        {!showNoteBox ? (
          <button
            onClick={() => {
              setNoteDraft(savedNote);
              setShowNoteBox(true);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-400"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            {savedNote ? 'Edit Catatan Pribadi' : 'Tambah Catatan / Mnemonic Sendiri'}
          </button>
        ) : (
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
                onClick={() => setShowNoteBox(false)}
                className="rounded-lg px-3 py-1 text-xs text-slate-400"
              >
                Batal
              </button>
              <button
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

      {/* 9. Active Recall SRS Buttons (4-button interval preview, no auto-skip) */}
      {mode !== 'cbt' && (
        <div className={`border-t pt-3 ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
          <p className="mb-2 text-[11px] font-semibold text-slate-400">
            Jadwalkan Ulang Memori (Active Recall SRS):
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { key: 'again', label: 'Lagi', days: srsPreview.again, activeCls: 'border-rose-500 bg-rose-500/25 ring-2 ring-rose-500/40', idleCls: 'border-rose-500/30 bg-rose-500/10', textDark: 'text-rose-200', textLight: 'text-rose-800' },
                { key: 'hard', label: 'Sulit', days: srsPreview.hard, activeCls: 'border-amber-500 bg-amber-500/25 ring-2 ring-amber-500/40', idleCls: 'border-amber-500/30 bg-amber-500/10', textDark: 'text-amber-200', textLight: 'text-amber-800' },
                { key: 'good', label: 'Bisa', days: srsPreview.good, activeCls: 'border-cyan-500 bg-cyan-500/25 ring-2 ring-cyan-500/40', idleCls: 'border-cyan-500/30 bg-cyan-500/10', textDark: 'text-cyan-200', textLight: 'text-cyan-800' },
                { key: 'easy', label: 'Mudah', days: srsPreview.easy, activeCls: 'border-emerald-500 bg-emerald-500/25 ring-2 ring-emerald-500/40', idleCls: 'border-emerald-500/30 bg-emerald-500/10', textDark: 'text-emerald-200', textLight: 'text-emerald-800' },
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
                <span className="text-[10px] font-semibold opacity-75">{btn.days}h</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
