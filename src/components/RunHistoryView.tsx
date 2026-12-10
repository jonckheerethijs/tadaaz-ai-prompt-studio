import {ArrowUpRight, Columns2, Search, Trash2} from 'lucide-react';
import {useMemo, useState} from 'react';
import {IMAGE_MODELS, type TestRunSummary} from '../types.ts';
import {formatSignedScore} from '../utils/scoring.ts';

interface RunHistoryViewProps {
  runs: TestRunSummary[];
  onLoadRunIntoWorkbench: (runId: string) => void;
  onInspectRun: (runId: string) => void;
  onDeleteRun: (runId: string) => void;
  onClearAllRuns: () => void;
}

export function RunHistoryView({
  runs,
  onLoadRunIntoWorkbench,
  onInspectRun,
  onDeleteRun,
  onClearAllRuns,
}: RunHistoryViewProps) {
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter(
      (r) =>
        (r.productPrompt || '').toLowerCase().includes(q) ||
        (r.systemPrompt || '').toLowerCase().includes(q) ||
        (r.model || '').toLowerCase().includes(q),
    );
  }, [runs, query]);

  const formatTimestamp = (ts: number) => {
    if (!ts) return 'Unknown time';
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <main className="mx-auto max-w-[1200px] px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E0D8] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917]">
            Saved Test Runs
          </h1>
          <p className="text-sm text-[#57534E]">
            Stored locally in your browser. Reload any past prompt and image
            configuration or reopen its comparison slider.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {runs.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#B91C1C]">Delete all runs?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllRuns();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B]"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-[#E5E0D8] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="rounded-lg border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] hover:text-[#B91C1C] whitespace-nowrap shrink-0"
              >
                Clear All History
              </button>
            ))}
        </div>
      </div>

      {runs.length > 0 && (
        <div className="mt-5 flex items-center gap-3">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by prompt or model..."
              className="w-full rounded-lg border border-[#E5E0D8] bg-white py-2 pr-3 pl-9 text-sm text-[#1C1917] placeholder:text-[#78716C] focus-visible:border-[#8C5828] focus-visible:outline-none"
            />
          </div>
          <span className="font-mono text-xs text-[#6B655E] tabular-nums">
            {filteredRuns.length} {filteredRuns.length === 1 ? 'run' : 'runs'}
          </span>
        </div>
      )}

      {filteredRuns.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#E5E0D8] bg-white p-10 text-center">
          <h2 className="font-display text-base font-semibold text-[#1C1917]">
            {runs.length === 0 ? 'No saved runs yet' : 'No matching runs'}
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            {runs.length === 0
              ? 'Each 8-render batch you run in the Workbench is automatically archived here for review.'
              : 'Try a different search keyword.'}
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filteredRuns.map((run) => {
            const modelMeta = IMAGE_MODELS.find((m) => m.id === run.model);

            return (
              <article
                key={run.id}
                className="overflow-hidden rounded-xl border border-[#E5E0D8] bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B655E]">
                      <span className="font-mono tabular-nums">
                        {formatTimestamp(run.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{modelMeta?.label || run.model}</span>
                      {run.apiProvider === 'vertex_ai' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Vertex AI</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Ratio {run.matchedAspectRatio}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {run.successCount}/8 renders
                      </span>
                      {run.votedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono font-medium tabular-nums ${
                              run.netScore > 0
                                ? 'text-[#15803D]'
                                : run.netScore < 0
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#1C1917]'
                            }`}
                          >
                            Score {formatSignedScore(run.netScore)} (
                            {run.votedCount} voted)
                          </span>
                        </>
                      )}
                      {run.totalCost > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            ${run.totalCost.toFixed(4)}
                          </span>
                        </>
                      )}
                    </div>

                    <p className="line-clamp-2 text-sm font-medium text-[#1C1917]">
                      {run.productPrompt || '(No product prompt)'}
                    </p>
                    {run.systemPrompt && (
                      <p className="line-clamp-1 text-xs text-[#6B655E]">
                        System: {run.systemPrompt}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {run.successCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onInspectRun(run.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFEA]"
                      >
                        <Columns2 className="h-3.5 w-3.5 text-[#8C5828]" />
                        Compare
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onLoadRunIntoWorkbench(run.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#8C5828] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#73461E]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Load into Workbench
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRun(run.id)}
                      aria-label="Delete saved run"
                      className="rounded-lg border border-[#E5E0D8] bg-white p-1.5 text-[#6B655E] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Strip of input images + up to 8 output thumbnails */}
                <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
                  {run.referenceThumbUrl && (
                    <div className="shrink-0">
                      <img
                        src={run.referenceThumbUrl}
                        alt="Reference input"
                        referrerPolicy="no-referrer"
                        className="h-16 w-16 rounded border border-[#E5E0D8] bg-[#F3EFEA] object-cover"
                      />
                      <span className="mt-1 block text-center font-mono text-[10px] text-[#6B655E]">
                        Ref
                      </span>
                    </div>
                  )}
                  {run.customerThumbUrl && (
                    <div className="shrink-0">
                      <img
                        src={run.customerThumbUrl}
                        alt="Customer input"
                        referrerPolicy="no-referrer"
                        className="h-16 w-16 rounded border border-[#8C5828]/50 bg-[#F3EFEA] object-cover"
                      />
                      <span className="mt-1 block text-center font-mono text-[10px] text-[#8C5828]">
                        Cust
                      </span>
                    </div>
                  )}
                  {(run.referenceThumbUrl || run.customerThumbUrl) && (
                    <div className="mx-1 h-14 w-px shrink-0 bg-[#E5E0D8]" />
                  )}
                  {run.renderThumbUrls.map((thumbUrl, idx) => (
                    <div key={idx} className="shrink-0">
                      {thumbUrl ? (
                        <button
                          type="button"
                          onClick={() => onInspectRun(run.id)}
                          className="block overflow-hidden rounded border border-[#E5E0D8] hover:border-[#8C5828]"
                        >
                          <img
                            src={thumbUrl}
                            alt={`Render ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-16 w-16 bg-[#F3EFEA] object-cover"
                          />
                        </button>
                      ) : (
                        <div className="flex h-16 w-16 items-center justify-center rounded border border-[#E5E0D8] bg-[#F3EFEA] font-mono text-[11px] text-[#78716C]">
                          Err
                        </div>
                      )}
                      <span className="mt-1 block text-center font-mono text-[10px] text-[#6B655E] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
