import type {
  ApiProvider,
  PromptPreset,
  RenderSlot,
  RenderVote,
  TestRunSummary,
} from '../types.ts';

export const VOTE_SCORE: Record<RenderVote, number> = {
  good: 1,
  medium: 0,
  bad: -1,
};

export interface VoteStats {
  goodCount: number;
  mediumCount: number;
  badCount: number;
  votedCount: number;
  netScore: number;
}

export function formatApiProviderLabel(apiProvider?: ApiProvider): string {
  return apiProvider === 'vertex_ai' ? 'Vertex AI' : 'Gemini API';
}

export function computeVoteStats(
  renders: Array<Partial<RenderSlot> | null | undefined>,
): VoteStats {
  let goodCount = 0;
  let mediumCount = 0;
  let badCount = 0;

  for (const slot of renders) {
    if (!slot || slot.status !== 'success' || !slot.imageDataUrl) continue;
    if (slot.vote === 'good') goodCount += 1;
    else if (slot.vote === 'medium') mediumCount += 1;
    else if (slot.vote === 'bad') badCount += 1;
  }

  const votedCount = goodCount + mediumCount + badCount;
  const netScore = goodCount - badCount;
  return {goodCount, mediumCount, badCount, votedCount, netScore};
}

export function formatSignedScore(score: number): string {
  if (score > 0) return `+${score}`;
  return String(score);
}

export function formatAverageScore(netScore: number, votedCount: number): string {
  if (votedCount === 0) return '—';
  const avg = netScore / votedCount;
  if (avg > 0) return `+${avg.toFixed(2)}`;
  if (avg < 0) return avg.toFixed(2);
  return '0.00';
}

export function resolvePresetNameForPrompt(
  promptText: string,
  type: 'system' | 'product',
  presets: PromptPreset[],
  selectedPresetId?: string | null,
): string | null {
  const normalized = (promptText || '').trim();
  if (!normalized) return null;

  if (selectedPresetId) {
    const selected = presets.find(
      (p) => p.id === selectedPresetId && p.type === type,
    );
    if (selected && (selected.content || '').trim() === normalized) {
      return selected.name;
    }
  }

  const exactMatch = presets.find(
    (p) => p.type === type && (p.content || '').trim() === normalized,
  );
  return exactMatch ? exactMatch.name : null;
}

export interface CombinationScoreRow {
  key: string;
  apiProvider: ApiProvider;
  apiProviderLabel: string;
  systemLabel: string;
  systemIsPreset: boolean;
  systemPrompt: string;
  productLabel: string;
  productIsPreset: boolean;
  productPrompt: string;
  runsCount: number;
  renderSuccessCount: number;
  goodCount: number;
  mediumCount: number;
  badCount: number;
  votedCount: number;
  netScore: number;
  avgScore: number;
  lastTestedAt: number;
  latestRunId: string;
}

export function buildCombinationScoreboard(
  runs: TestRunSummary[],
  presets: PromptPreset[],
): CombinationScoreRow[] {
  const map = new Map<string, CombinationScoreRow>();

  for (const run of runs) {
    const effectiveProvider: ApiProvider =
      run.apiProvider === 'vertex_ai' ? 'vertex_ai' : 'gemini_api';
    const sysNorm = (run.systemPrompt || '').trim();
    const prodNorm = (run.productPrompt || '').trim();

    const matchedSysPreset = resolvePresetNameForPrompt(
      sysNorm,
      'system',
      presets,
    );
    const effectiveSysPreset =
      matchedSysPreset || run.systemPresetName || null;

    const matchedProdPreset = resolvePresetNameForPrompt(
      prodNorm,
      'product',
      presets,
    );
    const effectiveProdPreset =
      matchedProdPreset || run.productPresetName || null;

    const sysKey = effectiveSysPreset
      ? `preset:${effectiveSysPreset}`
      : `text:${sysNorm}`;
    const prodKey = effectiveProdPreset
      ? `preset:${effectiveProdPreset}`
      : `text:${prodNorm}`;
    const key = `${effectiveProvider}|||${sysKey}|||${prodKey}`;

    const existing = map.get(key);
    if (!existing) {
      const votedCount = run.votedCount ?? 0;
      const netScore = run.netScore ?? 0;
      map.set(key, {
        key,
        apiProvider: effectiveProvider,
        apiProviderLabel: formatApiProviderLabel(effectiveProvider),
        systemLabel:
          effectiveSysPreset || (sysNorm ? sysNorm : '(No system prompt)'),
        systemIsPreset: Boolean(effectiveSysPreset),
        systemPrompt: run.systemPrompt || '',
        productLabel:
          effectiveProdPreset || (prodNorm ? prodNorm : '(No product prompt)'),
        productIsPreset: Boolean(effectiveProdPreset),
        productPrompt: run.productPrompt || '',
        runsCount: 1,
        renderSuccessCount: run.successCount ?? 0,
        goodCount: run.goodCount ?? 0,
        mediumCount: run.mediumCount ?? 0,
        badCount: run.badCount ?? 0,
        votedCount,
        netScore,
        avgScore: votedCount > 0 ? netScore / votedCount : 0,
        lastTestedAt: run.createdAt || 0,
        latestRunId: run.id,
      });
    } else {
      existing.runsCount += 1;
      existing.renderSuccessCount += run.successCount ?? 0;
      existing.goodCount += run.goodCount ?? 0;
      existing.mediumCount += run.mediumCount ?? 0;
      existing.badCount += run.badCount ?? 0;
      existing.votedCount += run.votedCount ?? 0;
      existing.netScore += run.netScore ?? 0;
      existing.avgScore =
        existing.votedCount > 0 ? existing.netScore / existing.votedCount : 0;
      if ((run.createdAt || 0) > existing.lastTestedAt) {
        existing.lastTestedAt = run.createdAt || 0;
        existing.latestRunId = run.id;
        existing.systemPrompt = run.systemPrompt || existing.systemPrompt;
        existing.productPrompt = run.productPrompt || existing.productPrompt;
      }
    }
  }

  return Array.from(map.values());
}
