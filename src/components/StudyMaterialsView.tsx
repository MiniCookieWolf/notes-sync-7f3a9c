import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Play,
  Search,
  Sparkles,
  Target,
  Video,
} from 'lucide-react';
import {
  loadClassifications,
  loadMaterialsIndex,
  loadSpecialtyMaterials,
} from '../lib/dataLoader';
import type {
  ClassificationCard,
  ManifestData,
  MaterialsIndexData,
  SpecialtyStudyMaterial,
  StudyResourceTarget,
  StudySubtopic,
} from '../lib/types';
import { StudyResourceModal } from './StudyResourceModal';

interface StudyMaterialsViewProps {
  manifest: ManifestData;
  dark: boolean;
  studiedSubtopics: Record<string, string>;
  onToggleStudied: (subtopicId: string) => void;
  onPracticeSubtopic: (specialty: string, subtopic: StudySubtopic) => void;
  onZoomImage: (src: string) => void;
  registerBackHandler?: (fn: (() => boolean) | null) => void;
  initialSpecialty?: string | null;
  initialSubtopicId?: string | null;
}

type FilterMode = 'all' | 'high_yield' | 'unstudied' | 'classifications';

const BASE = import.meta.env.BASE_URL;

function resolveAssetUrl(path: string): string {
  const clean = (path || '').replace(/^\/+/, '');
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${BASE}${clean}`;
}

export function StudyMaterialsView({
  manifest,
  dark,
  studiedSubtopics,
  onToggleStudied,
  onPracticeSubtopic,
  onZoomImage,
  registerBackHandler,
  initialSpecialty = null,
  initialSubtopicId = null,
}: StudyMaterialsViewProps) {
  const [indexData, setIndexData] = useState<MaterialsIndexData | null>(null);
  const [classificationsMap, setClassificationsMap] = useState<Record<string, ClassificationCard>>({});
  const [selectedSpec, setSelectedSpec] = useState<string | null>(initialSpecialty);
  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string | null>(initialSubtopicId);
  const [specMaterial, setSpecMaterial] = useState<SpecialtyStudyMaterial | null>(null);
  const [loadingSpec, setLoadingSpec] = useState(false);

  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [activeResource, setActiveResource] = useState<StudyResourceTarget | null>(null);

  useEffect(() => {
    loadMaterialsIndex().then(setIndexData);
    loadClassifications().then(setClassificationsMap);
  }, []);

  useEffect(() => {
    if (!selectedSpec) {
      setSpecMaterial(null);
      return;
    }
    let cancelled = false;
    setLoadingSpec(true);
    loadSpecialtyMaterials(selectedSpec).then((mat) => {
      if (!cancelled) {
        setSpecMaterial(mat);
        setLoadingSpec(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSpec]);

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (activeResource) {
        setActiveResource(null);
        return true;
      }
      if (selectedSubtopicId) {
        setSelectedSubtopicId(null);
        return true;
      }
      if (selectedSpec) {
        setSelectedSpec(null);
        return true;
      }
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, activeResource, selectedSubtopicId, selectedSpec]);

  const cardBg = dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white';
  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';

  const allSubtopics = indexData?.subtopics || [];
  const totalSubtopics = indexData?.totalSubtopics ?? manifest.totalStudySubtopics ?? allSubtopics.length;
  const studiedTotalCount = useMemo(
    () => allSubtopics.filter((s) => Boolean(studiedSubtopics[s.id])).length || Object.keys(studiedSubtopics).length,
    [allSubtopics, studiedSubtopics]
  );
  const overallPct = totalSubtopics > 0 ? Math.min(100, Math.round((studiedTotalCount / totalSubtopics) * 100)) : 0;

  const studiedBySpec = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of allSubtopics) {
      if (studiedSubtopics[s.id]) {
        counts[s.specialty] = (counts[s.specialty] || 0) + 1;
      }
    }
    return counts;
  }, [allSubtopics, studiedSubtopics]);

  const allClassifications = useMemo(() => Object.values(classificationsMap), [classificationsMap]);

  const filteredClassifications = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allClassifications.filter((c) => {
      if (selectedSpec && !c.specialties.includes(selectedSpec)) return false;
      if (!q) return true;
      return (
        c.heading.toLowerCase().includes(q) ||
        c.quickRule.toLowerCase().includes(q) ||
        c.bullets.some((b) => b.toLowerCase().includes(q)) ||
        c.specialties.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [allClassifications, query, selectedSpec]);

  const filteredIndexSubtopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allSubtopics.filter((sub) => {
      if (filterMode === 'high_yield' && !sub.highYield) return false;
      if (filterMode === 'unstudied' && studiedSubtopics[sub.id]) return false;
      if (!q) return filterMode !== 'all';
      return (
        sub.title.toLowerCase().includes(q) ||
        sub.topicTitle.toLowerCase().includes(q) ||
        sub.summary.toLowerCase().includes(q) ||
        sub.specialty.toLowerCase().includes(q)
      );
    });
  }, [allSubtopics, query, filterMode, studiedSubtopics]);

  const activeSubtopic: StudySubtopic | null = useMemo(() => {
    if (!specMaterial || !selectedSubtopicId) return null;
    for (const tp of specMaterial.topics) {
      for (const sub of tp.subtopics) {
        if (sub.id === selectedSubtopicId) return sub;
      }
    }
    return null;
  }, [specMaterial, selectedSubtopicId]);

  const specColorMap = useMemo(() => {
    const map: Record<string, { color: string; shortName: string; name: string }> = {};
    for (const sp of manifest.specialties) {
      map[sp.id] = { color: sp.color, shortName: sp.shortName, name: sp.name };
    }
    return map;
  }, [manifest.specialties]);

  // === LEVEL 3: FULL SUBTOPIC READER ===
  if (selectedSpec && selectedSubtopicId) {
    if (loadingSpec || !specMaterial) {
      return (
        <div className="space-y-3 py-8 text-center">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-3 border-teal-500 border-t-transparent" />
          <p className={`text-xs font-semibold ${mutedText}`}>Memuat materi high-yield...</p>
        </div>
      );
    }

    if (!activeSubtopic) {
      return (
        <div className={`rounded-2xl border p-5 text-center space-y-3 ${cardBg}`}>
          <p className="text-sm font-bold">Subtopik tidak ditemukan.</p>
          <button
            type="button"
            onClick={() => setSelectedSubtopicId(null)}
            className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white"
          >
            Kembali ke Daftar Topik
          </button>
        </div>
      );
    }

    const isStudied = Boolean(studiedSubtopics[activeSubtopic.id]);
    const linkedCards = activeSubtopic.classificationIds
      .map((id) => classificationsMap[id])
      .filter((c): c is ClassificationCard => Boolean(c));

    return (
      <div className="space-y-4 pb-6">
        {/* Top Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedSubtopicId(null)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
              dark
                ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {specMaterial.name}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleStudied(activeSubtopic.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                isStudied
                  ? dark
                    ? 'border-emerald-600 bg-emerald-950 text-emerald-200'
                    : 'border-emerald-500 bg-emerald-50 text-emerald-800'
                  : dark
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isStudied ? 'Sudah Dipelajari' : 'Tandai Dipelajari'}
            </button>
          </div>
        </div>

        {/* Subtopic Header Card */}
        <section className={`rounded-3xl border p-4 space-y-3 ${cardBg}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
              style={{ backgroundColor: specMaterial.color }}
            >
              {specMaterial.short}
            </span>
            {activeSubtopic.skdi && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  dark
                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                SKDI {activeSubtopic.skdi}
              </span>
            )}
            {activeSubtopic.highYield && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  dark
                    ? 'bg-amber-950 text-amber-300 border border-amber-700/60'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                <Sparkles className="h-3 w-3" /> High-Yield
              </span>
            )}
            <span className={`text-[11px] font-semibold ${mutedText}`}>
              • {activeSubtopic.topicTitle}
            </span>
          </div>

          <h2 className="text-lg font-black leading-snug">{activeSubtopic.title}</h2>

          <div
            className={`rounded-2xl border p-3.5 text-sm leading-relaxed ${
              dark
                ? 'border-teal-800/70 bg-teal-950/35 text-slate-100'
                : 'border-teal-200 bg-teal-50/80 text-slate-900'
            }`}
          >
            <div className={`text-[11px] font-extrabold uppercase tracking-wide mb-1 ${dark ? 'text-teal-300' : 'text-teal-800'}`}>
              Ringkasan Inti
            </div>
            <p>{activeSubtopic.summary}</p>
          </div>

          {activeSubtopic.questionCount > 0 && (
            <button
              type="button"
              onClick={() => onPracticeSubtopic(selectedSpec, activeSubtopic)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 hover:bg-teal-500 py-3 text-xs font-extrabold text-white shadow-md shadow-teal-600/20 transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              Latih {activeSubtopic.questionCount} Soal Subtopik Ini
            </button>
          )}
        </section>

        {/* Key Clues */}
        {activeSubtopic.keyClues.length > 0 && (
          <section className={`rounded-2xl border p-4 space-y-2 ${cardBg}`}>
            <h3 className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${dark ? 'text-amber-300' : 'text-amber-800'}`}>
              <Target className="h-4 w-4" /> Petunjuk Kunci &amp; Tanda Patognomonik
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm leading-relaxed">
              {activeSubtopic.keyClues.map((kc, i) => (
                <li
                  key={i}
                  className={`flex items-start gap-2 rounded-xl p-2.5 border ${
                    dark ? 'border-slate-800 bg-slate-950/60 text-slate-200' : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span>{kc}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Pathophysiology */}
        {activeSubtopic.pathophysiology && (
          <section className={`rounded-2xl border p-4 space-y-1.5 ${cardBg}`}>
            <h3 className={`text-xs font-extrabold uppercase tracking-wide ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
              Patofisiologi Singkat
            </h3>
            <p className={`text-xs sm:text-sm leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
              {activeSubtopic.pathophysiology}
            </p>
          </section>
        )}

        {/* Classifications */}
        {linkedCards.length > 0 && (
          <section className={`rounded-2xl border p-4 space-y-2.5 ${cardBg}`}>
            <h3 className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${dark ? 'text-indigo-300' : 'text-indigo-800'}`}>
              <Layers className="h-4 w-4" /> Klasifikasi, Derajat &amp; Kriteria ({linkedCards.length})
            </h3>
            <div className="space-y-2">
              {linkedCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveResource({ kind: 'classification', card })}
                  className={`w-full text-left rounded-xl border p-3 transition-colors ${
                    dark
                      ? 'border-indigo-700/60 bg-indigo-950/35 hover:bg-indigo-950/60'
                      : 'border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-extrabold ${dark ? 'text-indigo-200' : 'text-indigo-900'}`}>
                      {card.heading}
                    </span>
                    <span className={`text-[11px] font-bold shrink-0 ${dark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                      {card.bullets.length} poin →
                    </span>
                  </div>
                  <p className={`text-xs mt-1 leading-snug ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {card.quickRule}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Diagnostics & Management */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {activeSubtopic.diagnostics.length > 0 && (
            <section className={`rounded-2xl border p-4 space-y-2 ${cardBg}`}>
              <h3 className={`text-xs font-extrabold uppercase tracking-wide ${dark ? 'text-sky-300' : 'text-sky-800'}`}>
                Pemeriksaan Penunjang
              </h3>
              <ul className={`list-disc pl-4 space-y-1.5 text-xs sm:text-sm leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
                {activeSubtopic.diagnostics.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </section>
          )}

          {activeSubtopic.management.length > 0 && (
            <section className={`rounded-2xl border p-4 space-y-2 ${cardBg}`}>
              <h3 className={`text-xs font-extrabold uppercase tracking-wide ${dark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                Tatalaksana Lini Pertama
              </h3>
              <ul className={`list-disc pl-4 space-y-1.5 text-xs sm:text-sm leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-800'}`}>
                {activeSubtopic.management.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Pitfalls */}
        {activeSubtopic.pitfalls.length > 0 && (
          <section
            className={`rounded-2xl border p-4 space-y-2 ${
              dark
                ? 'border-rose-700/60 bg-rose-950/30 text-rose-100'
                : 'border-rose-200 bg-rose-50 text-rose-950'
            }`}
          >
            <h3 className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${dark ? 'text-rose-300' : 'text-rose-800'}`}>
              <AlertTriangle className="h-4 w-4" /> Jebakan Soal UKMPPD
            </h3>
            <ul className="list-disc pl-4 space-y-1.5 text-xs sm:text-sm leading-relaxed">
              {activeSubtopic.pitfalls.map((pf, i) => (
                <li key={i}>{pf}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Mediko Slide Notes & Diagrams (No headings inside <summary>) */}
        {activeSubtopic.slideNotes.length > 0 && (
          <section className={`rounded-2xl border p-4 space-y-2.5 ${cardBg}`}>
            <h3 className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${dark ? 'text-cyan-300' : 'text-cyan-800'}`}>
              <BookOpen className="h-4 w-4" /> Catatan Slide &amp; Diagram Mediko ({activeSubtopic.slideNotes.length})
            </h3>
            <div className="space-y-2">
              {activeSubtopic.slideNotes.map((sl) => (
                <details
                  key={sl.topicId}
                  className={`rounded-xl border ${
                    dark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <summary className="flex cursor-pointer select-none items-center justify-between gap-2 p-3 text-xs font-bold list-none">
                    <span className="truncate">
                      {sl.title}
                      {sl.skdi ? ` (SKDI ${sl.skdi})` : ''}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {sl.slideImages.length > 0 && (
                        <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${dark ? 'text-sky-300' : 'text-sky-700'}`}>
                          <ImageIcon className="h-3 w-3" /> {sl.slideImages.length}
                        </span>
                      )}
                      <ChevronDown className="h-4 w-4" />
                    </span>
                  </summary>
                  <div className="space-y-2.5 border-t border-slate-500/20 px-3 pb-3 pt-2 text-xs">
                    {sl.mnemonics.length > 0 && (
                      <div className={`rounded-lg p-2 font-semibold ${dark ? 'bg-amber-950/50 text-amber-200' : 'bg-amber-50 text-amber-900'}`}>
                        Mnemonik: {sl.mnemonics.join(' • ')}
                      </div>
                    )}
                    {sl.sections.map((sec, sIdx) => (
                      <div key={sIdx} className="space-y-1">
                        <p className={`font-bold ${mutedText}`}>{sec.heading}</p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {sec.bullets.slice(0, 12).map((b, bIdx) => (
                            <li key={bIdx}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    {sl.slideImages.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {sl.slideImages.map((img, iIdx) => {
                          const src = resolveAssetUrl(img);
                          return (
                            <button
                              key={iIdx}
                              type="button"
                              onClick={() => onZoomImage(src)}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                                dark
                                  ? 'border-slate-700 bg-slate-800 text-sky-300 hover:bg-slate-700'
                                  : 'border-slate-300 bg-white text-sky-800 hover:bg-slate-100'
                              }`}
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                              Perbesar Diagram {iIdx + 1}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {sl.sourceFile && (
                      <p className={`text-[10px] ${mutedText}`}>Sumber: {sl.sourceFile}</p>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </section>
        )}

        {/* Video Lecture Timestamps */}
        {activeSubtopic.videoTimestamps.length > 0 && (
          <section className={`rounded-2xl border p-4 space-y-2.5 ${cardBg}`}>
            <h3 className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${dark ? 'text-rose-300' : 'text-rose-800'}`}>
              <Video className="h-4 w-4" /> Video Kuliah Terkait ({activeSubtopic.videoTimestamps.length})
            </h3>
            <div className="space-y-2">
              {activeSubtopic.videoTimestamps.map((v, idx) => (
                <a
                  key={`${v.videoId}-${v.t}-${idx}`}
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-start justify-between gap-2.5 rounded-xl border p-3 transition-colors ${
                    dark
                      ? 'border-slate-800 bg-slate-950/60 hover:bg-slate-800 text-slate-100'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-mono font-bold text-white shrink-0">
                      <Play className="h-3 w-3" /> {v.ts}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{v.title}</p>
                      {v.snippet && (
                        <p className={`text-xs line-clamp-2 mt-0.5 ${mutedText}`}>{v.snippet}</p>
                      )}
                    </div>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60 mt-1" />
                </a>
              ))}
            </div>
          </section>
        )}

        <StudyResourceModal
          target={activeResource}
          dark={dark}
          classificationsMap={classificationsMap}
          studiedSubtopics={studiedSubtopics}
          onClose={() => setActiveResource(null)}
          onNavigateTarget={setActiveResource}
          onToggleStudied={onToggleStudied}
          onPracticeSubtopic={(sub) => onPracticeSubtopic(sub.specialty, sub)}
          onZoomImage={(src) => onZoomImage(src)}
        />
      </div>
    );
  }

  // === LEVEL 2: SPECIALTY TOPIC & SUBTOPIC LIST ===
  if (selectedSpec) {
    const meta = specColorMap[selectedSpec];
    const specSubsCount = specMaterial?.subtopicCount ?? 0;
    const specStudiedCount = studiedBySpec[selectedSpec] || 0;
    const specPct = specSubsCount > 0 ? Math.round((specStudiedCount / specSubsCount) * 100) : 0;
    const specClassCards = (specMaterial?.classificationIds || [])
      .map((id) => classificationsMap[id])
      .filter((c): c is ClassificationCard => Boolean(c));

    return (
      <div className="space-y-4 pb-6">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedSpec(null)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
              dark
                ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Semua Stase
          </button>
          <span className={`text-xs font-bold ${mutedText}`}>
            {specStudiedCount}/{specSubsCount} subtopik ({specPct}%)
          </span>
        </div>

        <section className={`rounded-3xl border p-4 space-y-2.5 ${cardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span
                className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white mb-1"
                style={{ backgroundColor: meta?.color || specMaterial?.color || '#0d9488' }}
              >
                Bobot UKMPPD {specMaterial?.weight ?? 0}%
              </span>
              <h2 className="text-lg font-black">{specMaterial?.name || meta?.name || selectedSpec}</h2>
            </div>
          </div>
          <div className={`h-2 w-full rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
            <div
              className="h-full rounded-full bg-teal-500 transition-all"
              style={{ width: `${specPct}%` }}
            />
          </div>
        </section>

        {specClassCards.length > 0 && (
          <section className="space-y-2">
            <h3 className={`text-xs font-extrabold uppercase tracking-wide ${mutedText}`}>
              Klasifikasi &amp; Kriteria Cepat Stase ({specClassCards.length})
            </h3>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {specClassCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveResource({ kind: 'classification', card })}
                  className={`min-w-[14rem] max-w-[16rem] shrink-0 rounded-2xl border p-3 text-left transition-colors ${
                    dark
                      ? 'border-indigo-700/60 bg-indigo-950/35 hover:bg-indigo-950/60'
                      : 'border-indigo-200 bg-indigo-50 hover:bg-indigo-100'
                  }`}
                >
                  <p className={`text-xs font-extrabold line-clamp-1 ${dark ? 'text-indigo-200' : 'text-indigo-900'}`}>
                    {card.heading}
                  </p>
                  <p className={`text-[11px] mt-1 line-clamp-2 ${mutedText}`}>{card.quickRule}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {loadingSpec ? (
          <div className="py-8 text-center">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-3 border-teal-500 border-t-transparent" />
          </div>
        ) : (
          <div className="space-y-4">
            {specMaterial?.topics.map((topic) => (
              <section key={topic.id} className="space-y-2">
                <div>
                  <h3 className="text-sm font-black">{topic.title}</h3>
                  {topic.subtitle && <p className={`text-xs ${mutedText}`}>{topic.subtitle}</p>}
                </div>
                <div className="space-y-2">
                  {topic.subtopics.map((sub) => {
                    const isStudied = Boolean(studiedSubtopics[sub.id]);
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSelectedSubtopicId(sub.id)}
                        className={`w-full rounded-2xl border p-3.5 text-left transition-colors flex items-start justify-between gap-3 ${
                          dark
                            ? 'border-slate-800 bg-slate-900 hover:border-teal-600/60'
                            : 'border-slate-200 bg-white hover:border-teal-500'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isStudied && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  dark ? 'bg-emerald-950 text-emerald-300' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                }`}
                              >
                                <CheckCircle2 className="h-3 w-3" /> Dipelajari
                              </span>
                            )}
                            {sub.skdi && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  dark ? 'bg-slate-800 text-emerald-300' : 'bg-emerald-50 text-emerald-800'
                                }`}
                              >
                                SKDI {sub.skdi}
                              </span>
                            )}
                            {sub.highYield && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  dark ? 'bg-amber-950 text-amber-300' : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                High-Yield
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-extrabold leading-snug">{sub.title}</p>
                          <p className={`text-xs line-clamp-2 ${mutedText}`}>{sub.summary}</p>
                          <div className={`flex flex-wrap items-center gap-2 text-[11px] font-semibold ${mutedText}`}>
                            <span>{sub.questionCount} soal</span>
                            {sub.slideNotes.length > 0 && <span>• {sub.slideNotes.length} slide</span>}
                            {sub.videoTimestamps.length > 0 && <span>• {sub.videoTimestamps.length} video</span>}
                            {sub.classificationIds.length > 0 && (
                              <span>• {sub.classificationIds.length} klasifikasi</span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className={`h-4 w-4 shrink-0 mt-1 ${mutedText}`} />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        <StudyResourceModal
          target={activeResource}
          dark={dark}
          classificationsMap={classificationsMap}
          studiedSubtopics={studiedSubtopics}
          onClose={() => setActiveResource(null)}
          onNavigateTarget={setActiveResource}
          onToggleStudied={onToggleStudied}
          onPracticeSubtopic={(sub) => onPracticeSubtopic(sub.specialty, sub)}
          onZoomImage={(src) => onZoomImage(src)}
        />
      </div>
    );
  }

  // === LEVEL 1: BERANDA MATERI (18 SPECIALTIES + SEARCH + 116 CLASSIFICATIONS) ===
  const specEntries = indexData?.specialties || manifest.specialties.map((s) => ({
    id: s.id,
    name: s.name,
    short: s.shortName,
    weight: s.weight,
    color: s.color,
    topicCount: s.studyTopicCount ?? 3,
    subtopicCount: s.studySubtopicCount ?? 8,
    classificationCount: s.classificationCount ?? 5,
  }));

  return (
    <div className="space-y-4 pb-6">
      {/* Progress Overview */}
      <section className={`rounded-3xl border p-4 space-y-2.5 ${cardBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black">Materi High-Yield 18 Stase UKMPPD</h2>
            <p className={`text-xs ${mutedText}`}>
              {indexData?.totalSubtopics ?? manifest.totalStudySubtopics ?? 0} subtopik terstruktur &bull;{' '}
              {allClassifications.length || manifest.totalClassifications || 116} tabel klasifikasi
            </p>
          </div>
          <span
            className={`rounded-xl px-2.5 py-1 text-xs font-extrabold ${
              dark ? 'bg-teal-950 text-teal-300' : 'bg-teal-50 text-teal-800 border border-teal-200'
            }`}
          >
            {overallPct}%
          </span>
        </div>
        <div className={`h-2.5 w-full rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
          <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${overallPct}%` }} />
        </div>
        <p className={`text-[11px] font-semibold ${mutedText}`}>
          {studiedTotalCount} dari {totalSubtopics} subtopik ditandai sudah dipelajari
        </p>
      </section>

      {/* Search & Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className={`absolute left-3.5 top-3 h-4 w-4 ${mutedText}`} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari topik, penyakit, atau klasifikasi (STEMI, Le Fort, Tinea)..."
            className={`w-full rounded-2xl border py-2.5 pl-10 pr-4 text-xs font-medium focus:border-teal-500 focus:outline-none ${
              dark ? 'border-slate-800 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
            }`}
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {(
            [
              { id: 'all', label: 'Semua Stase' },
              { id: 'high_yield', label: 'High-Yield' },
              { id: 'unstudied', label: 'Belum Dipelajari' },
              { id: 'classifications', label: `Klasifikasi (${allClassifications.length || 116})` },
            ] as const
          ).map((f) => {
            const active = filterMode === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : dark
                      ? 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode 1: Classifications Browser */}
      {filterMode === 'classifications' && (
        <div className="space-y-2">
          <p className={`text-xs font-semibold ${mutedText}`}>
            Menampilkan {filteredClassifications.length} tabel klasifikasi &amp; skor klinis
          </p>
          <div className="grid grid-cols-1 gap-2">
            {filteredClassifications.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => setActiveResource({ kind: 'classification', card })}
                className={`w-full rounded-2xl border p-3.5 text-left transition-colors ${cardBg} ${
                  dark ? 'hover:border-indigo-500/70' : 'hover:border-indigo-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      {card.skdi && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            dark ? 'bg-indigo-950 text-indigo-300' : 'bg-indigo-50 text-indigo-800'
                          }`}
                        >
                          SKDI {card.skdi}
                        </span>
                      )}
                      {card.specialties.slice(0, 3).map((s) => (
                        <span
                          key={s}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {specColorMap[s]?.shortName || s}
                        </span>
                      ))}
                    </div>
                    <p className="text-sm font-extrabold">{card.heading}</p>
                    <p className={`text-xs mt-1 line-clamp-2 ${mutedText}`}>{card.quickRule}</p>
                  </div>
                  <ChevronRight className={`h-4 w-4 shrink-0 mt-1 ${mutedText}`} />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mode 2: Active Search or Subtopic Filter Results */}
      {filterMode !== 'classifications' && (query.trim().length > 0 || filterMode !== 'all') && (
        <div className="space-y-3">
          {query.trim().length > 0 && filteredClassifications.length > 0 && (
            <div className="space-y-2">
              <p className={`text-xs font-bold uppercase tracking-wide ${dark ? 'text-indigo-300' : 'text-indigo-800'}`}>
                Klasifikasi Cocok ({filteredClassifications.slice(0, 5).length})
              </p>
              <div className="space-y-2">
                {filteredClassifications.slice(0, 5).map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setActiveResource({ kind: 'classification', card })}
                    className={`w-full rounded-2xl border p-3 text-left ${
                      dark ? 'border-indigo-700/60 bg-indigo-950/30' : 'border-indigo-200 bg-indigo-50'
                    }`}
                  >
                    <p className={`text-xs font-extrabold ${dark ? 'text-indigo-200' : 'text-indigo-900'}`}>
                      {card.heading}
                    </p>
                    <p className={`text-xs mt-0.5 line-clamp-1 ${mutedText}`}>{card.quickRule}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className={`text-xs font-semibold ${mutedText}`}>
            {filteredIndexSubtopics.length} subtopik ditemukan
          </p>
          <div className="space-y-2">
            {filteredIndexSubtopics.slice(0, 80).map((sub) => {
              const sm = specColorMap[sub.specialty];
              const isStudied = Boolean(studiedSubtopics[sub.id]);
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setSelectedSpec(sub.specialty);
                    setSelectedSubtopicId(sub.id);
                  }}
                  className={`w-full rounded-2xl border p-3.5 text-left transition-colors flex items-start justify-between gap-3 ${cardBg}`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: sm?.color || '#0d9488' }}
                      >
                        {sm?.shortName || sub.specialty}
                      </span>
                      {sub.skdi && (
                        <span className={`text-[10px] font-bold ${dark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                          SKDI {sub.skdi}
                        </span>
                      )}
                      {isStudied && (
                        <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${dark ? 'text-teal-300' : 'text-teal-700'}`}>
                          <CheckCircle2 className="h-3 w-3" /> Dipelajari
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-extrabold leading-snug">{sub.title}</p>
                    <p className={`text-xs line-clamp-2 ${mutedText}`}>{sub.summary}</p>
                  </div>
                  <ChevronRight className={`h-4 w-4 shrink-0 mt-1 ${mutedText}`} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mode 3: 18 Specialty Cards Grid */}
      {filterMode === 'all' && !query.trim() && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {specEntries.map((sp) => {
            const studied = studiedBySpec[sp.id] || 0;
            const total = sp.subtopicCount || 0;
            const pct = total > 0 ? Math.min(100, Math.round((studied / total) * 100)) : 0;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => {
                  setSelectedSpec(sp.id);
                  setSelectedSubtopicId(null);
                }}
                className={`rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${cardBg} ${
                  dark ? 'hover:border-teal-600/60' : 'hover:border-teal-500'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sp.color }}
                      />
                      <span className={`text-[11px] font-bold ${mutedText}`}>Bobot {sp.weight}%</span>
                    </div>
                    <p className="text-sm font-extrabold leading-snug">{sp.name}</p>
                  </div>
                  <ChevronRight className={`h-4 w-4 shrink-0 mt-1 ${mutedText}`} />
                </div>

                <div className={`mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold ${mutedText}`}>
                  <span>{sp.topicCount} topik</span>
                  <span>&bull; {sp.subtopicCount} subtopik</span>
                  <span>&bull; {sp.classificationCount} klasifikasi</span>
                </div>

                <div className="mt-2.5 space-y-1">
                  <div className={`h-1.5 w-full rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                    <div
                      className="h-full rounded-full bg-teal-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className={`text-[10px] font-semibold ${mutedText}`}>
                    {studied}/{total} dipelajari ({pct}%)
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <StudyResourceModal
        target={activeResource}
        dark={dark}
        classificationsMap={classificationsMap}
        studiedSubtopics={studiedSubtopics}
        onClose={() => setActiveResource(null)}
        onNavigateTarget={setActiveResource}
        onToggleStudied={onToggleStudied}
        onPracticeSubtopic={(sub) => onPracticeSubtopic(sub.specialty, sub)}
        onZoomImage={(src) => onZoomImage(src)}
      />
    </div>
  );
}
