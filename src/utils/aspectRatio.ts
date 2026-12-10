import type {GeminiImageModelId} from '../types.ts';

export interface AspectRatioCandidate {
  label: string;
  value: number;
  extendedOnly?: boolean;
}

export const SUPPORTED_ASPECT_RATIOS: AspectRatioCandidate[] = [
  {label: '1:1', value: 1 / 1},
  {label: '2:3', value: 2 / 3},
  {label: '3:2', value: 3 / 2},
  {label: '3:4', value: 3 / 4},
  {label: '4:3', value: 4 / 3},
  {label: '4:5', value: 4 / 5},
  {label: '5:4', value: 5 / 4},
  {label: '9:16', value: 9 / 16},
  {label: '16:9', value: 16 / 9},
  {label: '21:9', value: 21 / 9},
  {label: '1:4', value: 1 / 4, extendedOnly: true},
  {label: '1:8', value: 1 / 8, extendedOnly: true},
  {label: '4:1', value: 4 / 1, extendedOnly: true},
  {label: '8:1', value: 8 / 1, extendedOnly: true},
];

export function matchCustomerAspectRatio(
  width: number | undefined,
  height: number | undefined,
  model: GeminiImageModelId,
): {matchedRatio: string; exactDecimal: number | null; deltaPercent: number} {
  if (!width || !height || width <= 0 || height <= 0) {
    return {matchedRatio: '1:1', exactDecimal: null, deltaPercent: 0};
  }

  const target = width / height;
  const allowExtended = model === 'gemini-nano-banana-3';
  const candidates = SUPPORTED_ASPECT_RATIOS.filter(
    (c) => !c.extendedOnly || allowExtended,
  );

  let best = candidates[0];
  let bestLogDist = Math.abs(Math.log(target / best.value));

  for (const candidate of candidates) {
    const dist = Math.abs(Math.log(target / candidate.value));
    if (dist < bestLogDist) {
      best = candidate;
      bestLogDist = dist;
    }
  }

  const deltaPercent = Math.round((Math.abs(target - best.value) / target) * 1000) / 10;

  return {
    matchedRatio: best.label,
    exactDecimal: Math.round(target * 100) / 100,
    deltaPercent,
  };
}

export function aspectRatioToCss(ratioLabel: string | null | undefined): string {
  const [w, h] = String(ratioLabel || '1:1')
    .split(':')
    .map(Number);
  if (!w || !h || !Number.isFinite(w) || !Number.isFinite(h)) return '1 / 1';
  return `${w} / ${h}`;
}

export function formatDuration(ms: number | null): string {
  if (ms === null || Number.isNaN(ms)) return '—';
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatCost(cost: number | null | undefined): string {
  if (cost === null || cost === undefined || Number.isNaN(cost)) return '—';
  if (cost === 0) return '$0.0000';
  return `$${cost.toFixed(4)}`;
}
