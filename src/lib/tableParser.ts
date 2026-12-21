import type { DataTableBlock } from './types';

export type ContentBlock =
  | { kind: 'text'; text: string }
  | { kind: 'table'; table: DataTableBlock };

const HIGHLIGHT_STOP_WORDS = new Set([
  'dengan', 'tanpa', 'pasien', 'terapi', 'yang', 'pada', 'atau', 'untuk',
  'obat', 'dosis', 'pemberian', 'pemeriksaan', 'tindakan', 'tatalaksana',
  'diagnosis', 'jam', 'hari', 'minggu', 'bulan', 'tahun', 'derajat', 'kelas',
  'stadium', 'tipe', 'grade', 'stage', 'akut', 'kronis', 'kronik', 'ringan',
  'sedang', 'berat', 'awal', 'lini', 'pertama', 'oral', 'pilihan', 'kondisi',
  'gejala', 'tanda', 'klinis', 'normal', 'tinggi', 'rendah', 'meningkat',
  'menurun', 'kombinasi', 'maks', 'lebih', 'kurang', 'tidak', 'adalah',
]);

function escapeRx(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Matches a table row against the verified answer text (e.g. "Hipertensi Urgensi"
 * or "Captopril 25 mg SL") without false positives on generic units or short words.
 */
export function rowMatchesHighlight(row: string[], highlightQuery?: string): boolean {
  if (!highlightQuery) return false;
  const qClean = highlightQuery.toLowerCase().trim();
  if (qClean.length < 4) return false;

  const rowText = row.join(' ').toLowerCase();
  if (rowText.includes(qClean)) return true;

  const firstCol = (row[0] || '').toLowerCase().trim();
  if (firstCol.length >= 6 && qClean.includes(firstCol)) return true;

  const qTokens = Array.from(
    new Set(
      (qClean.match(/[a-z0-9]{4,}/g) || []).filter(
        (t) => !HIGHLIGHT_STOP_WORDS.has(t) && !/^\d+$/.test(t)
      )
    )
  );
  if (qTokens.length === 0) return false;

  let matchedCount = 0;
  let specificLongMatch = false;
  for (const tok of qTokens) {
    const rx = new RegExp(`\\b${escapeRx(tok)}\\b`, 'i');
    if (rx.test(rowText)) {
      matchedCount += 1;
      if (tok.length >= 6) specificLongMatch = true;
    }
  }
  if (qTokens.length >= 2 && matchedCount >= 2) return true;
  if (specificLongMatch) return true;

  return false;
}

/**
 * Splits text containing Markdown pipe tables (`Col1 | Col2\n--- | ---\nVal1 | Val2`)
 * into alternating text and structured DataTableBlock segments.
 */
export function parseMarkdownTableBlock(text: string): ContentBlock[] {
  const raw = (text || '').trim();
  if (!raw || !raw.includes('|')) {
    return raw ? [{ kind: 'text', text: raw }] : [];
  }

  const lines = raw.split('\n');
  const blocks: ContentBlock[] = [];
  let textBuf: string[] = [];

  const flushText = () => {
    const joined = textBuf.join('\n').trim();
    if (joined) blocks.push({ kind: 'text', text: joined });
    textBuf = [];
  };

  const splitRow = (line: string): string[] => {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map((c) => c.trim());
  };

  const isSeparatorLine = (line: string): boolean => {
    const cells = splitRow(line);
    return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
  };

  let i = 0;
  while (i < lines.length) {
    const cur = lines[i].trim();
    const nxt = i + 1 < lines.length ? lines[i + 1].trim() : '';
    if (cur.includes('|') && nxt.includes('|') && isSeparatorLine(nxt)) {
      const headers = splitRow(cur);
      if (headers.length >= 2) {
        flushText();
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim().includes('|')) {
          const rCells = splitRow(lines[j]);
          if (rCells.some((c) => c.length > 0)) {
            while (rCells.length < headers.length) rCells.push('—');
            rows.push(rCells.slice(0, headers.length));
          }
          j += 1;
        }
        if (rows.length > 0) {
          blocks.push({ kind: 'table', table: { headers, rows } });
          i = j;
          continue;
        }
      }
    }
    textBuf.push(lines[i]);
    i += 1;
  }

  flushText();
  return blocks;
}
