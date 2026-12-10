import type {PromptPreset} from '../types.ts';

export const SYSTEM_PROMPTS_CSV_PATH =
  '/assets/aistudio/20261209_systemprompts_e5bb2926.csv';
export const PRODUCT_PROMPTS_CSV_PATH =
  '/assets/aistudio/20261209_productprompts_6573b2ce.csv';

export function parseSemicolonCsv(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ';') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i++;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export function csvRowsToPresets(
  rows: string[][],
  type: 'system' | 'product',
): PromptPreset[] {
  const presets: PromptPreset[] = [];
  const timestamp = Date.now();

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 2) continue;
    const name = cols[0].trim();
    const content = cols.slice(1).join(';').trim();
    if (!name || !content) continue;

    presets.push({
      id: `${type}-csv-${i}-${name}`,
      type,
      name,
      content,
      updatedAt: timestamp,
    });
  }

  return presets;
}

export async function fetchDefaultCsvPresets(): Promise<PromptPreset[]> {
  const [sysRes, prodRes] = await Promise.all([
    fetch(SYSTEM_PROMPTS_CSV_PATH),
    fetch(PRODUCT_PROMPTS_CSV_PATH),
  ]);

  if (!sysRes.ok || !prodRes.ok) {
    throw new Error('Failed to fetch prompt CSV files.');
  }

  const [sysText, prodText] = await Promise.all([
    sysRes.text(),
    prodRes.text(),
  ]);

  const sysPresets = csvRowsToPresets(parseSemicolonCsv(sysText), 'system');
  const prodPresets = csvRowsToPresets(parseSemicolonCsv(prodText), 'product');

  return [...sysPresets, ...prodPresets];
}
