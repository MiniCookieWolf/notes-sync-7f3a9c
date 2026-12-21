import { useId, type ReactNode } from 'react';
import type { DataTableBlock } from '../lib/types';
import { rowMatchesHighlight } from '../lib/tableParser';
export { parseMarkdownTableBlock, rowMatchesHighlight, type ContentBlock } from '../lib/tableParser';

/** Safe React inline markdown renderer (**bold**, *italic*) without dangerouslySetInnerHTML. */
export function renderInlineMd(text: string): ReactNode {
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

interface ResponsiveTableProps {
  table: DataTableBlock;
  dark: boolean;
  highlightQuery?: string;
  compact?: boolean;
  maxRows?: number;
}

/**
 * Accessible responsive data table with sticky header + horizontal scroll region
 * (per Modern Web Guidance `responsive-table` pattern), zero page overflow at 360px.
 */
export function ResponsiveTable({
  table,
  dark,
  highlightQuery,
  compact = false,
  maxRows,
}: ResponsiveTableProps) {
  const captionId = useId();
  if (!table.headers?.length || !table.rows?.length) return null;

  const displayRows = maxRows && table.rows.length > maxRows
    ? (() => {
        const matched = table.rows.filter((r) => rowMatchesHighlight(r, highlightQuery));
        const others = table.rows.filter((r) => !rowMatchesHighlight(r, highlightQuery));
        return [...matched, ...others].slice(0, maxRows);
      })()
    : table.rows;

  const padCell = compact ? 'px-2 py-1.5 text-[11px]' : 'px-2.5 py-2 text-xs';
  const regionBg = dark ? 'border-slate-700/80 bg-slate-900/70' : 'border-slate-200 bg-white';
  const theadBg = dark ? 'bg-slate-800/95 text-indigo-200 border-slate-700' : 'bg-indigo-50/95 text-indigo-950 border-indigo-200';
  const rowDivider = dark ? 'border-slate-800' : 'border-slate-200/80';

  return (
    <div className="space-y-1">
      {table.title && (
        <p
          id={captionId}
          className={`text-[11px] font-extrabold tracking-wide ${dark ? 'text-indigo-200' : 'text-indigo-900'}`}
        >
          {table.title}
        </p>
      )}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={table.title ? captionId : undefined}
        aria-label={table.title ? undefined : table.headers.join(', ')}
        className={`max-w-full overflow-x-auto rounded-xl border ${regionBg} focus:outline-none focus:ring-2 focus:ring-indigo-500/60`}
      >
        <table className="w-full min-w-[260px] border-separate border-spacing-0 text-left">
          <thead className={`sticky top-0 z-10 ${theadBg}`}>
            <tr>
              {table.headers.map((h, hi) => (
                <th
                  key={hi}
                  scope="col"
                  className={`${padCell} border-b ${dark ? 'border-slate-700' : 'border-indigo-200'} font-extrabold leading-snug align-bottom ${
                    hi === 0 ? `sticky left-0 z-20 ${dark ? 'bg-slate-800' : 'bg-indigo-50'}` : ''
                  }`}
                >
                  {renderInlineMd(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, ri) => {
              const isHighlighted = rowMatchesHighlight(row, highlightQuery);
              const zebraBg =
                ri % 2 === 1
                  ? dark
                    ? 'bg-slate-800/35'
                    : 'bg-slate-50/75'
                  : dark
                    ? 'bg-slate-900/60'
                    : 'bg-white';
              const rowBg = isHighlighted
                ? dark
                  ? 'bg-emerald-950/70 text-emerald-100'
                  : 'bg-emerald-50 text-emerald-950'
                : zebraBg;
              const stickyBg = isHighlighted
                ? dark
                  ? 'bg-emerald-950 text-emerald-200'
                  : 'bg-emerald-100 text-emerald-950'
                : ri % 2 === 1
                  ? dark
                    ? 'bg-slate-800 text-slate-100'
                    : 'bg-slate-50 text-slate-900'
                  : dark
                    ? 'bg-slate-900 text-slate-100'
                    : 'bg-white text-slate-900';

              return (
                <tr key={ri} className={rowBg}>
                  {table.headers.map((_h, ci) => {
                    const cell = row[ci] ?? '—';
                    if (ci === 0) {
                      return (
                        <th
                          key={ci}
                          scope="row"
                          className={`${padCell} sticky left-0 z-[5] border-b ${rowDivider} font-bold leading-snug align-top max-w-[140px] ${stickyBg} ${
                            isHighlighted ? 'border-l-2 border-l-emerald-500' : ''
                          }`}
                        >
                          {renderInlineMd(cell)}
                        </th>
                      );
                    }
                    return (
                      <td
                        key={ci}
                        className={`${padCell} border-b ${rowDivider} leading-snug align-top ${
                          dark && !isHighlighted ? 'text-slate-200' : !isHighlighted ? 'text-slate-800' : ''
                        }`}
                      >
                        {renderInlineMd(cell)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {maxRows && table.rows.length > maxRows && (
        <p className={`text-[10px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
          Menampilkan {displayRows.length} dari {table.rows.length} baris — ketuk tombol Tabel untuk melihat selengkapnya.
        </p>
      )}
    </div>
  );
}
