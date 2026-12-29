import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ClassificationCard,
  StudySubtopic,
  StudyResourceTarget,
} from '../lib/types';
import { DiseaseEncyclopediaSections } from './DiseaseEncyclopediaSections';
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

function isPointerOutsideDialog(e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  );
}

export function StudyResourceModal({
  target,
  dark,
  classificationsMap = {},
  studiedSubtopics = {},
  onClose,
  onToggleStudied,
  onPracticeSubtopic,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const pointerDownOutside = useRef(false);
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

  // Reset modal scroll position whenever active resource changes
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [current]);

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
        const dlg = dialogRef.current;
        pointerDownOutside.current = Boolean(
          !supportsClosedBy && dlg && e.target === dlg && isPointerOutsideDialog(e, dlg)
        );
      }}
      onPointerUp={(e) => {
        const dlg = dialogRef.current;
        if (
          !supportsClosedBy &&
          pointerDownOutside.current &&
          dlg &&
          e.target === dlg &&
          isPointerOutsideDialog(e, dlg)
        ) {
          handleCloseClick();
        }
        pointerDownOutside.current = false;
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
                    ? current.subtopic.definition
                      ? 'Ensiklopedia Penyakit'
                      : 'Materi High-Yield'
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
            <h1 id={headingId} className="text-base sm:text-lg font-extrabold leading-snug">
              {modalTitle}
            </h1>
            {current.kind === 'subtopic' && current.subtopic.topicTitle && (
              <p className={`text-[11px] font-semibold mt-0.5 ${mutedText}`}>
                Topik: {current.subtopic.topicTitle}
              </p>
            )}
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
        <div ref={bodyRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4 text-sm leading-relaxed">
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
                <DiseaseEncyclopediaSections
                  subtopic={sub}
                  dark={dark}
                  linkedClassifications={subClasses}
                  onOpenClassification={(card) => pushTarget({ kind: 'classification', card })}
                  onZoomImage={(src) => setLocalZoom(src)}
                  compact
                />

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
                    Diagram &amp; Slide Gambar ({current.topic.slideImages.length})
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
