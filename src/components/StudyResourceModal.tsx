import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Play,
  Sparkles,
  Target,
  X,
  AlertTriangle,
} from 'lucide-react';
import type {
  ClassificationCard,
  StudySubtopic,
  StudyResourceTarget,
} from '../lib/types';
import { ImageZoomModal } from './ImageZoomModal';
import { ResponsiveTable } from './ResponsiveTable';
import { StructuredSlideSection } from './StructuredSlideSection';

interface Props {
  target: StudyResourceTarget | null;
  dark: boolean;
  classificationsMap?: Record<string, ClassificationCard>;
  studiedSubtopics?: Record<string, string>;
  onClose: () => void;
  onNavigateTarget?: (next: StudyResourceTarget) => void;
  onToggleStudied?: (subtopicId: string) => void;
  onPracticeSubtopic?: (subtopic: StudySubtopic) => void;
  onZoomImage?: (src: string, caption?: string) => void;
}

const BASE = import.meta.env.BASE_URL;

function resolveAssetUrl(path: string): string {
  const clean = (path || '').replace(/^\/+/, '');
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${BASE}${clean}`;
}

function tokenize(text: string): Set<string> {
  return new Set((text || '').toLowerCase().match(/[a-z0-9]{4,}/g) || []);
}

function bulletMatchesHighlight(bullet: string, highlight?: string): boolean {
  if (!highlight) return false;
  const hClean = highlight.toLowerCase().trim();
  if (!hClean) return false;
  if (hClean.length >= 4 && bullet.toLowerCase().includes(hClean)) return true;
  const hToks = tokenize(hClean);
  const bToks = tokenize(bullet);
  let hits = 0;
  for (const t of hToks) {
    if (bToks.has(t)) hits += 1;
  }
  return hToks.size > 0 && hits >= Math.min(2, hToks.size);
}

export function StudyResourceModal({
  target,
  dark,
  classificationsMap = {},
  studiedSubtopics = {},
  onClose,
  onNavigateTarget,
  onToggleStudied,
  onPracticeSubtopic,
  onZoomImage,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pointerDownOnBackdrop = useRef(false);
  const headingId = useId();

  const [stack, setStack] = useState<StudyResourceTarget[]>([]);
  const [localZoom, setLocalZoom] = useState<string | null>(null);

  // Reset local drill stack & local zoom whenever parent opens/changes external target
  useEffect(() => {
    setLocalZoom(null);
    if (target) {
      setStack([target]);
    } else {
      setStack([]);
    }
  }, [target]);

  const current = stack[stack.length - 1] ?? target;
  const canGoBack = stack.length > 1;

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (target) {
      if (!dlg.open) {
        try {
          dlg.showModal();
        } catch {
          // Ignore if already open
        }
      }
    } else if (dlg.open) {
      dlg.close();
    }
  }, [target]);

  const pushTarget = (next: StudyResourceTarget) => {
    setLocalZoom(null);
    setStack((prev) => [...prev, next]);
  };

  const popTarget = () => {
    setLocalZoom(null);
    setStack((prev) => (prev.length > 1 ? prev.slice(0, prev.length - 1) : prev));
  };

  const handleCloseClick = () => {
    setLocalZoom(null);
    const dlg = dialogRef.current;
    if (dlg && dlg.open) {
      dlg.close();
    } else {
      onClose();
    }
  };

  const supportsClosedBy = useMemo(
    () => typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype,
    []
  );

  if (!current) {
    return (
      <dialog
        ref={dialogRef}
        aria-labelledby={headingId}
        onClose={onClose}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="hidden"
      />
    );
  }

  const cardBg = dark ? 'bg-slate-900 text-slate-100 border-slate-700' : 'bg-white text-slate-900 border-slate-200';
  const headerBg = dark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200';
  const subCardBg = dark ? 'bg-slate-800/70 border-slate-700/80' : 'bg-slate-50 border-slate-200';
  const mutedText = dark ? 'text-slate-300' : 'text-slate-600';

  const modalTitle =
    current.kind === 'classification'
      ? current.card.heading
      : current.kind === 'subtopic'
        ? current.subtopic.title
        : current.topic.title;

  const badgeSkdi =
    current.kind === 'classification'
      ? current.card.skdi
      : current.kind === 'subtopic'
        ? current.subtopic.skdi
        : current.topic.skdi;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={() => {
        setLocalZoom(null);
        onClose();
      }}
      onCancel={(e) => {
        if (localZoom) {
          e.preventDefault();
          setLocalZoom(null);
          return;
        }
        if (canGoBack) {
          e.preventDefault();
          popTarget();
        }
      }}
      onPointerDown={(e) => {
        pointerDownOnBackdrop.current = e.target === dialogRef.current;
      }}
      onClick={(e) => {
        if (
          !supportsClosedBy &&
          pointerDownOnBackdrop.current &&
          e.target === dialogRef.current
        ) {
          handleCloseClick();
        }
        pointerDownOnBackdrop.current = false;
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-[min(94vw,48rem)] max-h-[88dvh] rounded-2xl border p-0 bg-transparent shadow-2xl backdrop:bg-slate-950/65 backdrop:backdrop-blur-xs open:flex open:flex-col"
    >
      <div className={`flex flex-col max-h-[88dvh] w-full rounded-2xl border overflow-hidden ${cardBg}`}>
        {/* Sticky Header */}
        <div className={`flex items-start justify-between gap-3 px-4 py-3.5 border-b shrink-0 backdrop-blur-sm ${headerBg}`}>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              {canGoBack && (
                <button
                  type="button"
                  onClick={popTarget}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold border transition-colors ${
                    dark
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Kembali
                </button>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  current.kind === 'classification'
                    ? dark
                      ? 'bg-indigo-950 text-indigo-300 border border-indigo-700/60'
                      : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                    : current.kind === 'subtopic'
                      ? dark
                        ? 'bg-teal-950 text-teal-300 border border-teal-700/60'
                        : 'bg-teal-50 text-teal-800 border border-teal-200'
                      : dark
                        ? 'bg-amber-950 text-amber-300 border border-amber-700/60'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {current.kind === 'classification'
                  ? 'Klasifikasi & Kriteria'
                  : current.kind === 'subtopic'
                    ? 'Materi High-Yield'
                    : 'Catatan Slide Mediko'}
              </span>
              {badgeSkdi && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    dark
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  SKDI {badgeSkdi}
                </span>
              )}
              {current.kind === 'subtopic' && current.subtopic.highYield && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                    dark
                      ? 'bg-amber-950 text-amber-300 border border-amber-700/60'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  High-Yield
                </span>
              )}
            </div>
            <h2 id={headingId} className="text-base sm:text-lg font-extrabold leading-snug">
              {modalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseClick}
            aria-label="Tutup jendela referensi"
            className={`p-2 rounded-xl border shrink-0 transition-colors ${
              dark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 text-sm leading-relaxed">
          {current.kind === 'classification' && (
            <>
              {current.card.quickRule && (
                <div
                  className={`rounded-xl p-3.5 border ${
                    dark
                      ? 'bg-indigo-950/60 border-indigo-700/60 text-indigo-100'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-950'
                  }`}
                >
                  <div className={`text-[11px] font-bold uppercase tracking-wide mb-1 ${dark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                    Aturan Cepat / Kunci Hafalan
                  </div>
                  <p className="font-medium leading-snug">{current.card.quickRule}</p>
                </div>
              )}

              {current.card.tables && current.card.tables.length > 0 ? (
                <div className="space-y-3">
                  {current.card.tables.map((tbl, ti) => (
                    <ResponsiveTable
                      key={ti}
                      table={tbl}
                      dark={dark}
                      highlightQuery={current.highlightAnswer}
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className={`text-xs font-bold uppercase tracking-wide ${mutedText}`}>
                    Kriteria Lengkap ({current.card.bullets.length} Poin)
                  </div>
                  <ul className="space-y-2">
                    {current.card.bullets.map((b, idx) => {
                      const isMatched = bulletMatchesHighlight(b, current.highlightAnswer);
                      return (
                        <li
                          key={idx}
                          className={`rounded-xl p-3 border text-sm leading-relaxed ${
                            isMatched
                              ? dark
                                ? 'bg-emerald-950/50 border-emerald-600/70 text-emerald-100'
                                : 'bg-emerald-50 border-emerald-400 text-emerald-950'
                              : subCardBg
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <span
                              className={`mt-0.5 w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                isMatched
                                  ? dark
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-emerald-700 text-white'
                                  : dark
                                    ? 'bg-slate-700 text-slate-200'
                                    : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="flex-1 min-w-0">
                              {isMatched && (
                                <span
                                  className={`inline-block mb-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    dark
                                      ? 'bg-emerald-800 text-emerald-100'
                                      : 'bg-emerald-700 text-white'
                                  }`}
                                >
                                  Cocok dengan Jawaban
                                </span>
                              )}
                              <div>{b}</div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {current.relatedSubtopics && current.relatedSubtopics.length > 0 && (
                <div className="pt-2 space-y-2">
                  <div className={`text-xs font-bold uppercase tracking-wide ${mutedText}`}>
                    Materi Subtopik Terkait
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {current.relatedSubtopics.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => pushTarget({ kind: 'subtopic', subtopic: sub })}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                          dark
                            ? 'bg-slate-800 border-slate-700 text-teal-300 hover:bg-slate-700'
                            : 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        {sub.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {current.kind === 'subtopic' && (() => {
            const sub = current.subtopic;
            const isStudied = Boolean(studiedSubtopics[sub.id]);
            const subClasses = (current.classifications || [])
              .concat(
                sub.classificationIds
                  .map((id) => classificationsMap[id])
                  .filter((c): c is ClassificationCard => Boolean(c))
              )
              .filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i);

            return (
              <>
                <div
                  className={`rounded-xl p-3.5 border ${
                    dark
                      ? 'bg-teal-950/40 border-teal-800/70 text-slate-100'
                      : 'bg-teal-50 border-teal-200 text-slate-900'
                  }`}
                >
                  <div className={`text-[11px] font-bold uppercase tracking-wide mb-1 ${dark ? 'text-teal-300' : 'text-teal-800'}`}>
                    Ringkasan Inti ({sub.topicTitle})
                  </div>
                  <p>{sub.summary}</p>
                </div>

                {sub.keyClues.length > 0 && (
                  <div className={`rounded-xl p-3.5 border space-y-2 ${subCardBg}`}>
                    <div className={`text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 ${dark ? 'text-amber-300' : 'text-amber-800'}`}>
                      <Target className="w-3.5 h-3.5" />
                      Petunjuk Kunci / Tanda Patognomonik
                    </div>
                    <ul className="space-y-1.5 list-disc pl-4">
                      {sub.keyClues.map((kc, i) => (
                        <li key={i}>{kc}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {sub.pathophysiology && (
                  <div className={`rounded-xl p-3.5 border space-y-1 ${subCardBg}`}>
                    <div className={`text-xs font-bold uppercase tracking-wide ${mutedText}`}>
                      Patofisiologi Singkat
                    </div>
                    <p>{sub.pathophysiology}</p>
                  </div>
                )}

                {subClasses.length > 0 && (
                  <div className="space-y-2">
                    <div className={`text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 ${mutedText}`}>
                      <Layers className="w-3.5 h-3.5" />
                      Klasifikasi & Kriteria Terkait (Klik untuk Tabel)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {subClasses.map((card) => (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => pushTarget({ kind: 'classification', card })}
                          className={`text-left rounded-xl p-3 border transition-colors ${
                            dark
                              ? 'bg-slate-800/90 border-indigo-700/60 hover:bg-slate-800'
                              : 'bg-indigo-50/70 border-indigo-200 hover:bg-indigo-100/80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className={`font-bold text-xs ${dark ? 'text-indigo-300' : 'text-indigo-800'}`}>
                              {card.heading}
                            </span>
                            {card.skdi && (
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${dark ? 'bg-indigo-900 text-indigo-200' : 'bg-indigo-200 text-indigo-900'}`}>
                                SKDI {card.skdi}
                              </span>
                            )}
                          </div>
                          <p className={`text-xs line-clamp-2 ${mutedText}`}>{card.quickRule}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sub.diagnostics.length > 0 && (
                    <div className={`rounded-xl p-3.5 border space-y-1.5 ${subCardBg}`}>
                      <div className={`text-xs font-bold uppercase tracking-wide ${dark ? 'text-sky-300' : 'text-sky-800'}`}>
                        Pemeriksaan Penunjang
                      </div>
                      <ul className="space-y-1.5 list-disc pl-4 text-xs sm:text-sm">
                        {sub.diagnostics.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {sub.management.length > 0 && (
                    <div className={`rounded-xl p-3.5 border space-y-1.5 ${subCardBg}`}>
                      <div className={`text-xs font-bold uppercase tracking-wide ${dark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                        Tatalaksana Lini Pertama
                      </div>
                      <ul className="space-y-1.5 list-disc pl-4 text-xs sm:text-sm">
                        {sub.management.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {sub.pitfalls.length > 0 && (
                  <div
                    className={`rounded-xl p-3.5 border space-y-1.5 ${
                      dark
                        ? 'bg-rose-950/40 border-rose-700/60 text-rose-100'
                        : 'bg-rose-50 border-rose-200 text-rose-950'
                    }`}
                  >
                    <div className={`text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 ${dark ? 'text-rose-300' : 'text-rose-800'}`}>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Jebakan Soal & Poin Krusial
                    </div>
                    <ul className="space-y-1 list-disc pl-4">
                      {sub.pitfalls.map((pf, i) => (
                        <li key={i}>{pf}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {sub.slideNotes.length > 0 && (
                  <details className={`rounded-xl border ${subCardBg}`}>
                    <summary className="px-3.5 py-2.5 text-xs font-bold cursor-pointer select-none flex items-center justify-between list-none">
                      <span>Catatan Slide & Diagram Mediko ({sub.slideNotes.length})</span>
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    </summary>
                    <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-slate-500/20">
                      {sub.slideNotes.map((sl) => (
                        <div key={sl.topicId} className="space-y-2">
                          <div className="font-bold text-xs flex flex-wrap items-center gap-1.5">
                            <span>{sl.title}</span>
                            {sl.sourceFile && (
                              <span className={`font-normal text-[11px] ${mutedText}`}>
                                ({sl.sourceFile})
                              </span>
                            )}
                          </div>
                          {sl.sections.map((sec, sIdx) => (
                            <StructuredSlideSection
                              key={sIdx}
                              section={sec}
                              dark={dark}
                              accent="cyan"
                            />
                          ))}
                          {sl.slideImages.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {sl.slideImages.map((img, iIdx) => {
                                const src = resolveAssetUrl(img);
                                return (
                                  <button
                                    key={iIdx}
                                    type="button"
                                    onClick={() => setLocalZoom(src)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                                      dark
                                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                                    Lihat Diagram {iIdx + 1}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                {sub.videoTimestamps.length > 0 && (
                  <div className="space-y-2">
                    <div className={`text-xs font-bold uppercase tracking-wide ${mutedText}`}>
                      Video Kuliah Terkait ({sub.videoTimestamps.length})
                    </div>
                    <div className="space-y-1.5">
                      {sub.videoTimestamps.map((v, idx) => (
                        <a
                          key={`${v.videoId}-${v.t}-${idx}`}
                          href={v.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`flex items-start justify-between gap-2.5 rounded-xl p-2.5 border transition-colors ${
                            dark
                              ? 'bg-slate-800/80 border-slate-700 hover:bg-slate-800 text-slate-100'
                              : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-900'
                          }`}
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <span
                              className={`mt-0.5 px-1.5 py-0.5 rounded text-[11px] font-mono font-bold shrink-0 inline-flex items-center gap-1 ${
                                dark
                                  ? 'bg-rose-950 text-rose-300 border border-rose-700/60'
                                  : 'bg-rose-50 text-rose-800 border border-rose-200'
                              }`}
                            >
                              <Play className="w-2.5 h-2.5" />
                              {v.ts}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{v.title}</div>
                              {v.snippet && (
                                <p className={`text-xs line-clamp-2 mt-0.5 ${mutedText}`}>{v.snippet}</p>
                              )}
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60 mt-1" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {(onToggleStudied || (onPracticeSubtopic && sub.questionCount > 0)) && (
                  <div className="pt-2 flex flex-wrap gap-2">
                    {onToggleStudied && (
                      <button
                        type="button"
                        onClick={() => onToggleStudied(sub.id)}
                        className={`flex-1 min-w-[11rem] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                          isStudied
                            ? dark
                              ? 'bg-emerald-950 border-emerald-600 text-emerald-200'
                              : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                            : dark
                              ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                              : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {isStudied ? 'Sudah Dipelajari' : 'Tandai Sudah Dipelajari'}
                      </button>
                    )}
                    {onPracticeSubtopic && sub.questionCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          handleCloseClick();
                          onPracticeSubtopic(sub);
                        }}
                        className="flex-1 min-w-[11rem] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors"
                      >
                        <Sparkles className="w-4 h-4" />
                        Latih {sub.questionCount} Soal Subtopik Ini
                      </button>
                    )}
                  </div>
                )}
              </>
            );
          })()}

          {current.kind === 'topic' && (
            <>
              {current.topic.sourceFile && (
                <div className={`text-xs ${mutedText}`}>Sumber: {current.topic.sourceFile}</div>
              )}

              {current.topic.mnemonics?.length > 0 && (
                <div
                  className={`rounded-xl p-3.5 border space-y-1 ${
                    dark
                      ? 'bg-amber-950/40 border-amber-700/60 text-amber-100'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className={`text-xs font-bold uppercase ${dark ? 'text-amber-300' : 'text-amber-800'}`}>
                    Jembatan Keledai / Mnemonik
                  </div>
                  <ul className="list-disc pl-4 space-y-1">
                    {current.topic.mnemonics.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-3">
                {current.topic.sections.map((sec, idx) => (
                  <StructuredSlideSection
                    key={idx}
                    section={sec}
                    dark={dark}
                    accent="emerald"
                  />
                ))}
              </div>

              {current.topic.slideImages?.length > 0 && (
                <div className="space-y-2">
                  <div className={`text-xs font-bold uppercase tracking-wide ${mutedText}`}>
                    Diagram & Slide Gambar ({current.topic.slideImages.length})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {current.topic.slideImages.map((img, i) => {
                      const src = resolveAssetUrl(img);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setLocalZoom(src)}
                          className={`rounded-xl overflow-hidden border p-1.5 text-left transition-colors ${
                            dark
                              ? 'border-slate-700 bg-slate-800 hover:border-sky-500'
                              : 'border-slate-200 bg-slate-50 hover:border-sky-500'
                          }`}
                        >
                          <img
                            src={src}
                            alt={`${current.topic.title} diagram ${i + 1}`}
                            loading="lazy"
                            className="w-full h-24 object-contain rounded-lg bg-white"
                          />
                          <div className={`text-[11px] font-semibold mt-1 text-center ${mutedText}`}>
                            Perbesar Gambar {i + 1}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {localZoom && (
        <ImageZoomModal
          src={localZoom}
          alt="Zoom Diagram Materi"
          onClose={() => setLocalZoom(null)}
        />
      )}
    </dialog>
  );
}
