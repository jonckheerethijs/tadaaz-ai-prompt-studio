import {
  AlertCircle,
  Columns2,
  Download,
  Play,
  RefreshCw,
} from 'lucide-react';
import type {ImageAsset, RenderSlot, RenderVote} from '../types.ts';
import {
  aspectRatioToCss,
  formatCost,
  formatDuration,
} from '../utils/aspectRatio.ts';
import {computeVoteStats, formatSignedScore} from '../utils/scoring.ts';
import {VoteControl} from './VoteControl.tsx';

interface VarianceGridProps {
  renders: RenderSlot[];
  matchedAspectRatio: string;
  modelLabel: string;
  customerImage: ImageAsset | null;
  referenceImage: ImageAsset | null;
  isRunning: boolean;
  canRun: boolean;
  onRunBatch: () => void;
  onRetrySlot: (slotIndex: number) => void;
  onOpenComparison: (slotIndex: number) => void;
  onDownloadSlot: (slot: RenderSlot) => void;
  onDownloadAll: () => void;
  onVoteSlot: (slotIndex: number, vote: RenderVote | null) => void;
  batchError: string | null;
}

export function VarianceGrid({
  renders,
  matchedAspectRatio,
  modelLabel,
  customerImage,
  referenceImage,
  isRunning,
  canRun,
  onRunBatch,
  onRetrySlot,
  onOpenComparison,
  onDownloadSlot,
  onDownloadAll,
  onVoteSlot,
  batchError,
}: VarianceGridProps) {
  const hasAnyAttempt = renders.some((r) => r.status !== 'idle');
  const completedRenders = renders.filter(
    (r) => r.status === 'success' && r.imageDataUrl,
  );
  const runningCount = renders.filter((r) => r.status === 'running').length;
  const errorCount = renders.filter((r) => r.status === 'error').length;
  const blockedCount = renders.filter((r) => Boolean(r.blockReason)).length;

  const avgMs =
    completedRenders.length > 0
      ? Math.round(
          completedRenders.reduce((acc, r) => acc + (r.durationMs ?? 0), 0) /
            completedRenders.length,
        )
      : null;

  const totalCost = renders.reduce(
    (acc, r) => acc + (r.estimatedCost ?? 0),
    0,
  );
  const hasCostData = renders.some((r) => r.estimatedCost !== null);
  const voteStats = computeVoteStats(renders);

  const firstSuccessIndex = completedRenders[0]?.index ?? 0;

  return (
    <section className="flex-1 p-6 lg:p-8">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E0D8] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-[#1C1917]">
            8-Render Variance Matrix
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B655E]">
            <span>{modelLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Ratio {matchedAspectRatio}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {completedRenders.length}/8 completed
            </span>
            {runningCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#B45309] tabular-nums">
                  {runningCount} generating
                </span>
              </>
            )}
            {blockedCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#B91C1C] tabular-nums">
                  {blockedCount} blocked
                </span>
              </>
            )}
            {errorCount - blockedCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#B91C1C] tabular-nums">
                  {errorCount - blockedCount} failed
                </span>
              </>
            )}
            {avgMs !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Avg {formatDuration(avgMs)}
                </span>
              </>
            )}
            {hasCostData && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Est. {formatCost(totalCost)}
                </span>
              </>
            )}
            {voteStats.votedCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono font-medium tabular-nums ${
                    voteStats.netScore > 0
                      ? 'text-[#15803D]'
                      : voteStats.netScore < 0
                        ? 'text-[#B91C1C]'
                        : 'text-[#1C1917]'
                  }`}
                >
                  Score {formatSignedScore(voteStats.netScore)} (
                  {voteStats.votedCount}/{completedRenders.length} voted)
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {completedRenders.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => onOpenComparison(firstSuccessIndex)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFEA] whitespace-nowrap shrink-0"
              >
                <Columns2 className="h-3.5 w-3.5 text-[#8C5828]" />
                {customerImage || referenceImage
                  ? 'Compare Slider'
                  : 'Inspect Renders'}
              </button>
              <button
                type="button"
                onClick={onDownloadAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#F3EFEA] hover:text-[#1C1917] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download All
              </button>
            </>
          )}
        </div>
      </div>

      {batchError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{batchError}</p>
        </div>
      )}

      {!hasAnyAttempt ? (
        <div className="mt-8 rounded-xl border border-[#E5E0D8] bg-white p-10 text-center">
          <div className="mx-auto max-w-lg space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#1C1917]">
              Ready to evaluate prompt variance
            </h2>
            <p className="text-sm leading-relaxed text-[#57534E]">
              Attach an optional Reference Image and Customer Uploaded Image on
              the left, configure your System Prompt and Product Prompt, and run
              8 independent renders using the production image-only modality and
              safety pipeline at ratio{' '}
              <span className="font-mono">{matchedAspectRatio}</span>.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onRunBatch}
                disabled={!canRun || isRunning}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8C5828] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#73461E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" />
                Run 8 Renders
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {renders.map((slot) => {
            const num = String(slot.index + 1).padStart(2, '0');
            return (
              <article
                key={slot.index}
                className="flex flex-col overflow-hidden rounded-lg border border-[#E5E0D8] bg-white"
              >
                <div
                  style={{aspectRatio: aspectRatioToCss(matchedAspectRatio)}}
                  className="relative w-full shrink-0 overflow-hidden bg-[#F3EFEA]"
                >
                  {slot.status === 'success' && slot.imageDataUrl ? (
                    <button
                      type="button"
                      onClick={() => onOpenComparison(slot.index)}
                      className="group absolute inset-0 block h-full w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#8C5828]"
                      aria-label={`Open comparison for render ${num}`}
                    >
                      <img
                        src={slot.imageDataUrl}
                        alt={`Render ${num}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.015]"
                      />
                      <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded bg-[#1C1917]/75 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                        {customerImage || referenceImage
                          ? 'Compare Before / After'
                          : 'Inspect'}
                      </span>
                    </button>
                  ) : slot.status === 'running' ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#F3EFEA] p-4">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#D4CDC2] border-t-[#8C5828]" />
                      <span className="font-mono text-xs text-[#6B655E] tabular-nums">
                        Rendering {num}…
                      </span>
                    </div>
                  ) : slot.status === 'error' ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-[#FEF2F2] p-4 text-center">
                      <AlertCircle className="h-5 w-5 text-[#B91C1C]" />
                      <p className="line-clamp-4 text-xs leading-snug text-[#B91C1C]">
                        {slot.blockReason
                          ? `Blocked: ${slot.blockReason}`
                          : slot.errorMessage || 'Generation failed'}
                      </p>
                      <button
                        type="button"
                        onClick={() => onRetrySlot(slot.index)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#FECACA] bg-white px-2.5 py-1 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry
                      </button>
                    </div>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-mono text-xs text-[#78716C]">
                      Slot {num}
                    </div>
                  )}
                </div>

                {/* Unboxed metadata footer */}
                <div className="flex items-center justify-between gap-2 border-t border-[#E5E0D8] px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-1.5 font-mono text-[#57534E] tabular-nums">
                    <span className="font-medium text-[#1C1917]">{num}</span>
                    {slot.durationMs !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(slot.durationMs)}</span>
                      </>
                    )}
                    {slot.estimatedCost !== null && slot.estimatedCost > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatCost(slot.estimatedCost)}</span>
                      </>
                    )}
                    {slot.status === 'error' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate text-[#B91C1C]">
                          {slot.blockReason ? 'Blocked' : 'Error'}
                        </span>
                      </>
                    )}
                  </div>

                  {slot.status === 'success' && slot.imageDataUrl && (
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenComparison(slot.index)}
                        className="text-xs font-medium text-[#8C5828] hover:text-[#73461E] whitespace-nowrap"
                      >
                        Compare
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadSlot(slot)}
                        aria-label={`Download render ${num}`}
                        className="text-[#6B655E] hover:text-[#1C1917]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {slot.status === 'success' && slot.imageDataUrl && (
                  <div className="border-t border-[#E5E0D8] bg-[#FAF8F5] px-2.5 py-2">
                    <VoteControl
                      compact
                      slotLabel={num}
                      value={slot.vote ?? null}
                      onChange={(nextVote) => onVoteSlot(slot.index, nextVote)}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
