import { useId } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BookMarked,
  BookOpen,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FlaskConical,
  Globe2,
  Image as ImageIcon,
  Layers,
  Microscope,
  Pill,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Target,
  TrendingUp,
  Video,
} from 'lucide-react';
import type { ClassificationCard, StudySubtopic } from '../lib/types';
import { StructuredSlideSection } from './StructuredSlideSection';

interface DiseaseEncyclopediaSectionsProps {
  subtopic: StudySubtopic;
  dark: boolean;
  linkedClassifications: ClassificationCard[];
  onOpenClassification: (card: ClassificationCard) => void;
  onZoomImage: (src: string) => void;
  compact?: boolean;
}

const BASE = import.meta.env.BASE_URL;

function resolveAssetUrl(path: string): string {
  const clean = (path || '').replace(/^\/+/, '');
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${BASE}${clean}`;
}

export function DiseaseEncyclopediaSections({
  subtopic: sub,
  dark,
  linkedClassifications,
  onOpenClassification,
  onZoomImage,
  compact = false,
}: DiseaseEncyclopediaSectionsProps) {
  const idPrefix = useId();
  const cardBg = dark
    ? 'bg-slate-800/70 border-slate-700/80 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-900';
  const bodyText = dark ? 'text-slate-200' : 'text-slate-800';
  const mutedText = dark ? 'text-slate-400' : 'text-slate-600';
  const pad = compact ? 'p-3.5' : 'p-4';

  const definitionText = sub.definition?.trim() || sub.summary;
  const hasClinical =
    (sub.clinicalFeatures && sub.clinicalFeatures.length > 0) || sub.keyClues.length > 0;

  const navItems: Array<{ key: string; label: string; show: boolean }> = [
    { key: 'definisi', label: 'Definisi', show: Boolean(definitionText) },
    { key: 'epidemiologi', label: 'Epidemiologi', show: Boolean(sub.epidemiology) },
    { key: 'faktor-risiko', label: 'Faktor Risiko', show: Boolean(sub.riskFactors?.length) },
    { key: 'etiologi', label: 'Etiologi', show: Boolean(sub.etiology?.length) },
    { key: 'patofisiologi', label: 'Patogenesis', show: Boolean(sub.pathophysiology) },
    { key: 'gejala', label: 'Gejala Klinis', show: hasClinical },
    { key: 'penunjang', label: 'Penunjang', show: sub.diagnostics.length > 0 },
    { key: 'tatalaksana', label: 'Tatalaksana', show: sub.management.length > 0 },
    { key: 'komplikasi', label: 'Komplikasi', show: Boolean(sub.complications?.length) },
    { key: 'pencegahan', label: 'Pencegahan', show: Boolean(sub.prevention?.length) },
    { key: 'prognosis', label: 'Prognosis', show: Boolean(sub.prognosis) },
    { key: 'video', label: 'Video Bimbel', show: sub.videoTimestamps.length > 0 },
  ].filter((x) => x.show);

  const jumpTo = (key: string) => {
    const el = document.getElementById(`${idPrefix}-${key}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-3.5">
      {/* Quick-Jump Section Navigation Pills */}
      {navItems.length >= 4 && (
        <div
          aria-label="Navigasi cepat bagian materi"
          className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar"
        >
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => jumpTo(item.key)}
              className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                dark
                  ? 'border-slate-700 bg-slate-800/90 text-slate-200 hover:border-teal-500 hover:text-teal-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500 hover:text-teal-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* 1. Definisi & Ringkasan Inti */}
      {definitionText && (
        <section
          id={`${idPrefix}-definisi`}
          className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${
            dark
              ? 'border-teal-800/70 bg-teal-950/35 text-slate-100'
              : 'border-teal-200 bg-teal-50/85 text-slate-900'
          }`}
        >
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-teal-300' : 'text-teal-800'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            1. Definisi
          </h3>
          <p className={`text-xs sm:text-sm leading-relaxed ${bodyText}`}>{definitionText}</p>
          {sub.definition && sub.summary && sub.definition.trim() !== sub.summary.trim() && (
            <p
              className={`pt-1.5 text-xs leading-relaxed border-t ${
                dark ? 'border-teal-800/50 text-teal-200/90' : 'border-teal-200 text-teal-900'
              }`}
            >
              <strong>Inti UKMPPD:</strong> {sub.summary}
            </p>
          )}
        </section>
      )}

      {/* 2. Epidemiologi & 3. Faktor Risiko */}
      {(sub.epidemiology || (sub.riskFactors && sub.riskFactors.length > 0)) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {sub.epidemiology && (
            <section
              id={`${idPrefix}-epidemiologi`}
              className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
            >
              <h3
                className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
                  dark ? 'text-indigo-300' : 'text-indigo-800'
                }`}
              >
                <Globe2 className="h-3.5 w-3.5 shrink-0" />
                2. Epidemiologi
              </h3>
              <p className={`text-xs sm:text-sm leading-relaxed ${bodyText}`}>{sub.epidemiology}</p>
            </section>
          )}

          {sub.riskFactors && sub.riskFactors.length > 0 && (
            <section
              id={`${idPrefix}-faktor-risiko`}
              className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
            >
              <h3
                className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
                  dark ? 'text-orange-300' : 'text-orange-800'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                3. Faktor Risiko
              </h3>
              <ul className={`list-disc pl-4 space-y-1 text-xs sm:text-sm leading-relaxed ${bodyText}`}>
                {sub.riskFactors.map((rf, i) => (
                  <li key={i}>{rf}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* 4. Etiologi */}
      {sub.etiology && sub.etiology.length > 0 && (
        <section
          id={`${idPrefix}-etiologi`}
          className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
        >
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-violet-300' : 'text-violet-800'
            }`}
          >
            <Microscope className="h-3.5 w-3.5 shrink-0" />
            4. Etiologi
          </h3>
          <ul className={`list-disc pl-4 space-y-1 text-xs sm:text-sm leading-relaxed ${bodyText}`}>
            {sub.etiology.map((et, i) => (
              <li key={i}>{et}</li>
            ))}
          </ul>
        </section>
      )}

      {/* 5. Patogenesis & Patofisiologi */}
      {sub.pathophysiology && (
        <section
          id={`${idPrefix}-patofisiologi`}
          className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
        >
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-cyan-300' : 'text-cyan-800'
            }`}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            5. Patogenesis &amp; Patofisiologi
          </h3>
          <p className={`text-xs sm:text-sm leading-relaxed ${bodyText}`}>{sub.pathophysiology}</p>
        </section>
      )}

      {/* 6. Gejala Klinis & Tanda Patognomonik */}
      {hasClinical && (
        <section
          id={`${idPrefix}-gejala`}
          className={`scroll-mt-3 rounded-2xl border ${pad} space-y-2.5 ${cardBg}`}
        >
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-amber-300' : 'text-amber-800'
            }`}
          >
            <Stethoscope className="h-3.5 w-3.5 shrink-0" />
            6. Gejala Klinis &amp; Tanda Khas / Patognomonik
          </h3>

          {sub.clinicalFeatures && sub.clinicalFeatures.length > 0 && (
            <div className="space-y-1">
              <p className={`text-[11px] font-bold uppercase tracking-wide ${mutedText}`}>
                Manifestasi Klinis Utama
              </p>
              <ul className={`list-disc pl-4 space-y-1 text-xs sm:text-sm leading-relaxed ${bodyText}`}>
                {sub.clinicalFeatures.map((cf, i) => (
                  <li key={i}>{cf}</li>
                ))}
              </ul>
            </div>
          )}

          {sub.keyClues.length > 0 && (
            <div
              className={`rounded-xl border p-3 space-y-1.5 ${
                dark
                  ? 'border-amber-600/40 bg-amber-950/25 text-amber-100'
                  : 'border-amber-200 bg-amber-50/90 text-amber-950'
              }`}
            >
              <p
                className={`text-[11px] font-extrabold uppercase tracking-wide flex items-center gap-1 ${
                  dark ? 'text-amber-300' : 'text-amber-800'
                }`}
              >
                <Target className="h-3.5 w-3.5 shrink-0" />
                Tanda Khas / Patognomonik (Kata Kunci Soal)
              </p>
              <ul className="space-y-1 list-disc pl-4 text-xs sm:text-sm leading-relaxed">
                {sub.keyClues.map((kc, i) => (
                  <li key={i}>{kc}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Klasifikasi & Kriteria Terkait (Clickable Tables) */}
      {linkedClassifications.length > 0 && (
        <section className={`rounded-2xl border ${pad} space-y-2.5 ${cardBg}`}>
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-indigo-300' : 'text-indigo-800'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            Klasifikasi, Derajat &amp; Kriteria Terkait ({linkedClassifications.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {linkedClassifications.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => onOpenClassification(card)}
                className={`text-left rounded-xl p-3 border transition-colors ${
                  dark
                    ? 'bg-indigo-950/40 border-indigo-700/60 hover:bg-indigo-950/70'
                    : 'bg-indigo-50/80 border-indigo-200 hover:bg-indigo-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`font-extrabold text-xs ${dark ? 'text-indigo-200' : 'text-indigo-900'}`}>
                    {card.heading}
                  </span>
                  <span
                    className={`text-[10px] font-bold shrink-0 px-1.5 py-0.5 rounded ${
                      dark ? 'bg-indigo-900 text-indigo-200' : 'bg-indigo-200 text-indigo-900'
                    }`}
                  >
                    {card.tables && card.tables.length > 0
                      ? `${card.tables.length} tabel →`
                      : `${card.bullets.length} poin →`}
                  </span>
                </div>
                <p className={`text-xs line-clamp-2 ${mutedText}`}>{card.quickRule}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 7. Pemeriksaan Penunjang & 8. Penatalaksanaan */}
      {(sub.diagnostics.length > 0 || sub.management.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {sub.diagnostics.length > 0 && (
            <section
              id={`${idPrefix}-penunjang`}
              className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
            >
              <h3
                className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
                  dark ? 'text-sky-300' : 'text-sky-800'
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                7. Pemeriksaan Penunjang
              </h3>
              <ul className={`list-disc pl-4 space-y-1.5 text-xs sm:text-sm leading-relaxed ${bodyText}`}>
                {sub.diagnostics.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </section>
          )}

          {sub.management.length > 0 && (
            <section
              id={`${idPrefix}-tatalaksana`}
              className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
            >
              <h3
                className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
                  dark ? 'text-emerald-300' : 'text-emerald-800'
                }`}
              >
                <Pill className="h-3.5 w-3.5 shrink-0" />
                8. Penatalaksanaan
              </h3>
              <ul className={`list-disc pl-4 space-y-1.5 text-xs sm:text-sm leading-relaxed ${bodyText}`}>
                {sub.management.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* 9. Komplikasi & 10. Pencegahan */}
      {((sub.complications && sub.complications.length > 0) ||
        (sub.prevention && sub.prevention.length > 0)) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {sub.complications && sub.complications.length > 0 && (
            <section
              id={`${idPrefix}-komplikasi`}
              className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
            >
              <h3
                className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
                  dark ? 'text-rose-300' : 'text-rose-800'
                }`}
              >
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                9. Komplikasi
              </h3>
              <ul className={`list-disc pl-4 space-y-1 text-xs sm:text-sm leading-relaxed ${bodyText}`}>
                {sub.complications.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </section>
          )}

          {sub.prevention && sub.prevention.length > 0 && (
            <section
              id={`${idPrefix}-pencegahan`}
              className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
            >
              <h3
                className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
                  dark ? 'text-teal-300' : 'text-teal-800'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                10. Pencegahan
              </h3>
              <ul className={`list-disc pl-4 space-y-1 text-xs sm:text-sm leading-relaxed ${bodyText}`}>
                {sub.prevention.map((pr, i) => (
                  <li key={i}>{pr}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* 11. Prognosis */}
      {sub.prognosis && (
        <section
          id={`${idPrefix}-prognosis`}
          className={`scroll-mt-3 rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}
        >
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-emerald-300' : 'text-emerald-800'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 shrink-0" />
            11. Prognosis
          </h3>
          <p className={`text-xs sm:text-sm leading-relaxed ${bodyText}`}>{sub.prognosis}</p>
        </section>
      )}

      {/* Highlight & Jembatan Keledai Bimbel */}
      {sub.bimbelPearls && sub.bimbelPearls.length > 0 && (
        <section
          className={`rounded-2xl border ${pad} space-y-1.5 ${
            dark
              ? 'border-fuchsia-700/50 bg-fuchsia-950/25 text-fuchsia-100'
              : 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-950'
          }`}
        >
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-fuchsia-300' : 'text-fuchsia-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            Highlight &amp; Jembatan Keledai Bimbel
          </h3>
          <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm leading-relaxed">
            {sub.bimbelPearls.map((bp, i) => (
              <li key={i}>{bp}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Jebakan Soal UKMPPD */}
      {sub.pitfalls.length > 0 && (
        <section
          className={`rounded-2xl border ${pad} space-y-1.5 ${
            dark
              ? 'border-rose-700/60 bg-rose-950/30 text-rose-100'
              : 'border-rose-200 bg-rose-50 text-rose-950'
          }`}
        >
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-rose-300' : 'text-rose-800'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Jebakan Soal UKMPPD
          </h3>
          <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm leading-relaxed">
            {sub.pitfalls.map((pf, i) => (
              <li key={i}>{pf}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Catatan Slide & Diagram Mediko (no headings inside <summary>) */}
      {sub.slideNotes.length > 0 && (
        <section className={`rounded-2xl border ${pad} space-y-2 ${cardBg}`}>
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-cyan-300' : 'text-cyan-800'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5 shrink-0" />
            Catatan Slide &amp; Diagram Mediko ({sub.slideNotes.length})
          </h3>
          <div className="space-y-2">
            {sub.slideNotes.map((sl) => (
              <details
                key={sl.topicId}
                className={`rounded-xl border ${
                  dark ? 'border-slate-700/80 bg-slate-900/70' : 'border-slate-200 bg-white'
                }`}
              >
                <summary className="flex cursor-pointer select-none items-center justify-between gap-2 px-3 py-2.5 text-xs font-bold list-none">
                  <span className="truncate">
                    {sl.title}
                    {sl.skdi ? ` (SKDI ${sl.skdi})` : ''}
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {sl.slideImages.length > 0 && (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${
                          dark ? 'text-sky-300' : 'text-sky-700'
                        }`}
                      >
                        <ImageIcon className="h-3 w-3" /> {sl.slideImages.length}
                      </span>
                    )}
                    <ChevronDown className="h-4 w-4 shrink-0" />
                  </span>
                </summary>
                <div className="space-y-2.5 border-t border-slate-500/20 px-3 pb-3 pt-2 text-xs">
                  {sl.mnemonics.length > 0 && (
                    <div
                      className={`rounded-lg p-2 font-semibold ${
                        dark ? 'bg-amber-950/50 text-amber-200' : 'bg-amber-50 text-amber-900'
                      }`}
                    >
                      Mnemonik: {sl.mnemonics.join(' • ')}
                    </div>
                  )}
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
                            onClick={() => onZoomImage(src)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                              dark
                                ? 'border-slate-700 bg-slate-800 text-sky-300 hover:bg-slate-700'
                                : 'border-slate-300 bg-white text-sky-800 hover:bg-slate-100'
                            }`}
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            Lihat Diagram {iIdx + 1}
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

      {/* Video Kuliah Bimbel YouTube */}
      {sub.videoTimestamps.length > 0 && (
        <section
          id={`${idPrefix}-video`}
          className={`scroll-mt-3 rounded-2xl border ${pad} space-y-2 ${cardBg}`}
        >
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-rose-300' : 'text-rose-800'
            }`}
          >
            <Video className="h-3.5 w-3.5 shrink-0" />
            Video Kuliah Bimbel Terkait ({sub.videoTimestamps.length})
          </h3>
          <div className="space-y-1.5">
            {sub.videoTimestamps.map((v, idx) => (
              <a
                key={`${v.videoId}-${v.t}-${idx}`}
                href={v.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-start justify-between gap-2.5 rounded-xl border p-2.5 transition-colors ${
                  dark
                    ? 'border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-100'
                    : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-900'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-0.5 inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-mono font-bold text-white shrink-0">
                    <Play className="h-2.5 w-2.5" />
                    {v.ts}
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

      {/* Referensi Resmi & Sumber Bimbel */}
      {sub.references && sub.references.length > 0 && (
        <section className={`rounded-2xl border ${pad} space-y-1.5 ${cardBg}`}>
          <h3
            className={`text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 ${
              dark ? 'text-slate-300' : 'text-slate-700'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5 shrink-0" />
            Referensi Resmi &amp; Sumber Bimbel
          </h3>
          <ul className={`list-disc pl-4 space-y-0.5 text-[11px] leading-relaxed ${mutedText}`}>
            {sub.references.map((ref, i) => (
              <li key={i}>{ref}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

