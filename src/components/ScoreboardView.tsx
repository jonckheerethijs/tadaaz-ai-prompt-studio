import {ArrowUpRight, RotateCcw, Search} from 'lucide-react';
import {useMemo, useState} from 'react';
import type {ApiProvider, PromptPreset, TestRunSummary} from '../types.ts';
import {
  buildCombinationScoreboard,
  formatAverageScore,
  formatSignedScore,
  type CombinationScoreRow,
} from '../utils/scoring.ts';

interface ScoreboardViewProps {
  runs: TestRunSummary[];
  presets: PromptPreset[];
  onLoadCombination: (row: CombinationScoreRow) => void;
  onResetAllScores: () => Promise<void> | void;
  onGoToWorkbench: () => void;
}

type SortKey = 'net' | 'avg' | 'votes' | 'recent';
type BackendFilter = 'all' | ApiProvider;

export function ScoreboardView({
  runs,
  presets,
  onLoadCombination,
  onResetAllScores,
  onGoToWorkbench,
}: ScoreboardViewProps) {
  const [query, setQuery] = useState('');
  const [backendFilter, setBackendFilter] = useState<BackendFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('net');
  const [onlyVoted, setOnlyVoted] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const allRows = useMemo(
    () => buildCombinationScoreboard(runs, presets),
    [runs, presets],
  );

  const totals = useMemo(() => {
    let good = 0;
    let medium = 0;
    let bad = 0;
    let voted = 0;
    let net = 0;
    for (const row of allRows) {
      good += row.goodCount;
      medium += row.mediumCount;
      bad += row.badCount;
      voted += row.votedCount;
      net += row.netScore;
    }
    return {good, medium, bad, voted, net};
  }, [allRows]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allRows.filter((row) => {
      if (backendFilter !== 'all' && row.apiProvider !== backendFilter) {
        return false;
      }
      if (onlyVoted && row.votedCount === 0) return false;
      if (!q) return true;
      return (
        row.apiProviderLabel.toLowerCase().includes(q) ||
        row.systemLabel.toLowerCase().includes(q) ||
        row.productLabel.toLowerCase().includes(q) ||
        row.systemPrompt.toLowerCase().includes(q) ||
        row.productPrompt.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortKey === 'net') {
        if (b.netScore !== a.netScore) return b.netScore - a.netScore;
        if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
        return b.votedCount - a.votedCount;
      }
      if (sortKey === 'avg') {
        if (a.votedCount === 0 && b.votedCount > 0) return 1;
        if (b.votedCount === 0 && a.votedCount > 0) return -1;
        if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
        return b.votedCount - a.votedCount;
      }
      if (sortKey === 'votes') {
        if (b.votedCount !== a.votedCount) return b.votedCount - a.votedCount;
        return b.netScore - a.netScore;
      }
      return b.lastTestedAt - a.lastTestedAt;
    });

    return list;
  }, [allRows, backendFilter, onlyVoted, query, sortKey]);

  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      await onResetAllScores();
      setConfirmReset(false);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E0D8] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917]">
            Prompt Combination Scoreboard
          </h1>
          <p className="text-sm text-[#57534E]">
            Aggregated ratings per API Backend, System Prompt, and Product
            Prompt combination (Good +1, Medium 0, Bad -1).
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {totals.voted > 0 &&
            (confirmReset ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#B91C1C]">
                  Reset all {totals.voted} votes?
                </span>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleConfirmReset()}
                  className="rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isResetting ? 'Resetting…' : 'Confirm Reset'}
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-[#E5E0D8] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] transition-colors hover:border-[#FECACA] hover:text-[#B91C1C] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset All Scores
              </button>
            ))}
        </div>
      </div>

      {/* Summary metrics bar */}
      {allRows.length > 0 && (
        <div className="mt-6 grid grid-cols-2 divide-y divide-[#E5E0D8] overflow-hidden rounded-xl border border-[#E5E0D8] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-4">
            <div className="text-xs font-medium text-[#6B655E]">
              Prompt Combinations
            </div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#1C1917] tabular-nums">
              {allRows.length}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#6B655E] tabular-nums">
              {runs.length} {runs.length === 1 ? 'test run' : 'test runs'}
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs font-medium text-[#6B655E]">
              Voted Renders
            </div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#1C1917] tabular-nums">
              {totals.voted}
            </div>
            <div className="mt-0.5 flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="text-[#15803D]">{totals.good} Good</span>
              <span aria-hidden="true" className="text-[#D4CDC2]">
                ·
              </span>
              <span className="text-[#57534E]">{totals.medium} Med</span>
              <span aria-hidden="true" className="text-[#D4CDC2]">
                ·
              </span>
              <span className="text-[#B91C1C]">{totals.bad} Bad</span>
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs font-medium text-[#6B655E]">
              Overall Net Score
            </div>
            <div
              className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                totals.net > 0
                  ? 'text-[#15803D]'
                  : totals.net < 0
                    ? 'text-[#B91C1C]'
                    : 'text-[#1C1917]'
              }`}
            >
              {totals.voted > 0 ? formatSignedScore(totals.net) : '—'}
            </div>
            <div className="mt-0.5 text-xs text-[#6B655E]">
              Sum of Good (+1) and Bad (-1)
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs font-medium text-[#6B655E]">
              Average Score / Vote
            </div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#1C1917] tabular-nums">
              {formatAverageScore(totals.net, totals.voted)}
            </div>
            <div className="mt-0.5 text-xs text-[#6B655E]">
              Range -1.00 to +1.00
            </div>
          </div>
        </div>
      )}

      {/* Search & Sort Controls */}
      {allRows.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by backend or prompt..."
                className="w-full rounded-lg border border-[#E5E0D8] bg-white py-2 pr-3 pl-9 text-sm text-[#1C1917] placeholder:text-[#78716C] focus-visible:border-[#8C5828] focus-visible:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by API backend"
              className="inline-flex rounded-lg border border-[#E5E0D8] bg-[#F3EFEA] p-0.5"
            >
              {(
                [
                  {id: 'all', label: 'All Backends'},
                  {id: 'gemini_api', label: 'Gemini API'},
                  {id: 'vertex_ai', label: 'Vertex AI'},
                ] as {id: BackendFilter; label: string}[]
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setBackendFilter(option.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    backendFilter === option.id
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#6B655E] hover:text-[#1C1917]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#57534E] select-none">
              <input
                type="checkbox"
                checked={onlyVoted}
                onChange={(e) => setOnlyVoted(e.target.checked)}
                className="h-4 w-4 rounded border-[#D4CDC2] accent-[#8C5828]"
              />
              Voted only
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#6B655E]">Sort by</span>
            <div
              role="group"
              aria-label="Sort scoreboard rows"
              className="inline-flex rounded-lg border border-[#E5E0D8] bg-[#F3EFEA] p-0.5"
            >
              {(
                [
                  {id: 'net', label: 'Net Score'},
                  {id: 'avg', label: 'Average'},
                  {id: 'votes', label: 'Most Voted'},
                  {id: 'recent', label: 'Recent'},
                ] as {id: SortKey; label: string}[]
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setSortKey(option.id)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    sortKey === option.id
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#6B655E] hover:text-[#1C1917]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Empty state or Table */}
      {filteredAndSorted.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#E5E0D8] bg-white p-10 text-center">
          <h2 className="font-display text-base font-semibold text-[#1C1917]">
            {allRows.length === 0
              ? 'No prompt combinations tested yet'
              : 'No matching combinations'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#57534E]">
            {allRows.length === 0
              ? 'Run an 8-render test batch in the Workbench and rate successful generations as Good (+1), Medium (0), or Bad (-1) to compare prompt combinations.'
              : 'Adjust your search filter or uncheck Voted only.'}
          </p>
          {allRows.length === 0 && (
            <button
              type="button"
              onClick={onGoToWorkbench}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#8C5828] px-4 py-2 text-sm font-medium text-white hover:bg-[#73461E] whitespace-nowrap shrink-0"
            >
              Go to Workbench
            </button>
          )}
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border border-[#E5E0D8] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E0D8] bg-[#FAF8F5] text-xs font-semibold text-[#57534E]">
                <th className="px-4 py-3">System Prompt</th>
                <th className="px-4 py-3">Product Prompt</th>
                <th className="px-4 py-3 whitespace-nowrap">Backend</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Runs
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Votes (G / M / B)
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Avg
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Net Score
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E0D8]">
              {filteredAndSorted.map((row) => {
                const netColor =
                  row.votedCount === 0
                    ? 'text-[#78716C]'
                    : row.netScore > 0
                      ? 'text-[#15803D]'
                      : row.netScore < 0
                        ? 'text-[#B91C1C]'
                        : 'text-[#1C1917]';

                return (
                  <tr
                    key={row.key}
                    className="align-top transition-colors hover:bg-[#FAF8F5]/75"
                  >
                    <td className="max-w-[260px] px-4 py-3.5">
                      <div className="font-medium text-[#1C1917]">
                        {row.systemIsPreset ? (
                          row.systemLabel
                        ) : (
                          <span className="line-clamp-2">{row.systemLabel}</span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6B655E]">
                        <span>{row.systemIsPreset ? 'Preset' : 'Custom text'}</span>
                        {row.systemIsPreset && row.systemPrompt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">
                              {row.systemPrompt.slice(0, 60)}
                            </span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="max-w-[280px] px-4 py-3.5">
                      <div className="font-medium text-[#1C1917]">
                        {row.productIsPreset ? (
                          row.productLabel
                        ) : (
                          <span className="line-clamp-2">{row.productLabel}</span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6B655E]">
                        <span>
                          {row.productIsPreset ? 'Preset' : 'Custom text'}
                        </span>
                        {row.productIsPreset && row.productPrompt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">
                              {row.productPrompt.slice(0, 60)}
                            </span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          row.apiProvider === 'vertex_ai'
                            ? 'text-[#8C5828]'
                            : 'text-[#57534E]'
                        }
                      >
                        {row.apiProviderLabel}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right font-mono text-xs text-[#57534E] tabular-nums whitespace-nowrap">
                      <div>{row.runsCount}</div>
                      <div className="text-[11px] text-[#78716C]">
                        {row.renderSuccessCount} ok
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <span className="text-[#15803D]">
                          +{row.goodCount} G
                        </span>
                        <span aria-hidden="true" className="text-[#D4CDC2]">
                          /
                        </span>
                        <span className="text-[#57534E]">
                          {row.mediumCount} M
                        </span>
                        <span aria-hidden="true" className="text-[#D4CDC2]">
                          /
                        </span>
                        <span className="text-[#B91C1C]">
                          -{row.badCount} B
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#78716C]">
                        {row.votedCount} voted
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right font-mono text-xs text-[#57534E] tabular-nums whitespace-nowrap">
                      {formatAverageScore(row.netScore, row.votedCount)}
                    </td>

                    <td
                      className={`px-4 py-3.5 text-right font-mono text-base font-semibold tabular-nums whitespace-nowrap ${netColor}`}
                    >
                      {row.votedCount > 0
                        ? formatSignedScore(row.netScore)
                        : '—'}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onLoadCombination(row)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#8C5828] hover:bg-[#FAF8F5] whitespace-nowrap shrink-0"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#8C5828]" />
                        Test Again
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
