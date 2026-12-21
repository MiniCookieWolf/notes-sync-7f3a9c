import type { MateriSection } from '../lib/types';
import { ResponsiveTable, renderInlineMd } from './ResponsiveTable';

interface StructuredSlideSectionProps {
  section: MateriSection;
  dark: boolean;
  accent?: 'cyan' | 'emerald' | 'indigo';
}

/**
 * Renders a MateriSection cleanly with either:
 * 1. A reconstructed responsive HTML table (`section.table`), OR
 * 2. Hierarchical indented subheadings & bullets (`section.items`), OR
 * 3. Legacy flat bullets fallback.
 */
export function StructuredSlideSection({
  section,
  dark,
  accent = 'cyan',
}: StructuredSlideSectionProps) {
  const headColor =
    accent === 'emerald'
      ? dark
        ? 'text-emerald-300'
        : 'text-emerald-900'
      : accent === 'indigo'
        ? dark
          ? 'text-indigo-300'
          : 'text-indigo-900'
        : dark
          ? 'text-cyan-300'
          : 'text-cyan-900';

  const bulletDot =
    accent === 'emerald'
      ? dark
        ? 'bg-emerald-400'
        : 'bg-emerald-700'
      : accent === 'indigo'
        ? dark
          ? 'bg-indigo-400'
          : 'bg-indigo-700'
        : dark
          ? 'bg-cyan-400'
          : 'bg-cyan-700';

  const subBorder = (indent: number) => {
    if (indent >= 2) {
      return dark
        ? 'border-l-2 border-amber-500/60 bg-amber-950/20 text-amber-200'
        : 'border-l-2 border-amber-500 bg-amber-50/80 text-amber-950';
    }
    return dark
      ? 'border-l-2 border-rose-500/60 bg-rose-950/20 text-rose-200'
      : 'border-l-2 border-rose-500 bg-rose-50/80 text-rose-950';
  };

  const cardSurface =
    accent === 'emerald'
      ? dark
        ? 'bg-slate-900/80 border border-slate-800'
        : 'bg-white border border-emerald-100'
      : dark
        ? 'bg-slate-900/80 border border-slate-800'
        : 'bg-white border border-cyan-100';

  return (
    <div className={`rounded-xl p-2.5 space-y-1.5 ${cardSurface}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`text-xs font-extrabold ${headColor}`}>{section.heading}</p>
        {section.skdi && (
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
              dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
            }`}
          >
            SKDI {section.skdi}
          </span>
        )}
      </div>

      {section.table ? (
        <ResponsiveTable table={section.table} dark={dark} compact />
      ) : section.items && section.items.length > 0 ? (
        <div className="space-y-1">
          {section.items.map((item, idx) => {
            const ind = Math.max(0, Math.min(2, item.indent || 0));
            const marginCls = ind === 0 ? '' : ind === 1 ? 'ml-3.5' : 'ml-7';

            if (item.isSubheading) {
              return (
                <div
                  key={idx}
                  className={`${marginCls} mt-2 rounded-r-lg px-2.5 py-1 text-[11px] font-extrabold tracking-wide ${subBorder(ind)}`}
                >
                  {renderInlineMd(item.text)}
                </div>
              );
            }

            return (
              <div
                key={idx}
                className={`${marginCls} flex items-start gap-2 text-xs leading-relaxed ${
                  ind >= 1
                    ? `border-l pl-2.5 ${dark ? 'border-slate-700/80 text-slate-200' : 'border-slate-300 text-slate-800'}`
                    : dark
                      ? 'text-slate-200'
                      : 'text-slate-800'
                }`}
              >
                <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${ind >= 2 ? (dark ? 'bg-amber-400' : 'bg-amber-600') : ind === 1 ? (dark ? 'bg-rose-400' : 'bg-rose-600') : bulletDot}`} />
                <span className="flex-1 min-w-0">{renderInlineMd(item.text)}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-1">
          {(section.bullets || []).map((b, bi) => (
            <div
              key={bi}
              className={`flex items-start gap-2 text-xs leading-relaxed ${
                dark ? 'text-slate-200' : 'text-slate-800'
              }`}
            >
              <span className={`mt-1.5 h-1 w-1 shrink-0 rounded-full ${bulletDot}`} />
              <span className="flex-1 min-w-0">{renderInlineMd(b)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
