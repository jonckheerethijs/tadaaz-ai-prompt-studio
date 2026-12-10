import {Play, Square} from 'lucide-react';
import type {ActiveView} from '../types.ts';

interface TopBarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  isRunning: boolean;
  canRun: boolean;
  onRunBatch: () => void;
  onAbortBatch: () => void;
}

const NAV_ITEMS: {id: ActiveView; label: string}[] = [
  {id: 'workbench', label: 'Workbench'},
  {id: 'scoreboard', label: 'Scoreboard'},
  {id: 'history', label: 'Run History'},
  {id: 'presets', label: 'Presets'},
];

export function TopBar({
  activeView,
  onSelectView,
  isRunning,
  canRun,
  onRunBatch,
  onAbortBatch,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E0D8] bg-[#FAF8F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        <button
          type="button"
          onClick={() => onSelectView('workbench')}
          className="font-display text-lg font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C5828]"
        >
          Prompt &amp; Variance Studio
        </button>

        <nav className="flex items-center gap-7" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C5828] ${
                  isActive
                    ? 'text-[#1C1917]'
                    : 'text-[#6B655E] hover:text-[#1C1917]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[#8C5828]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          {isRunning ? (
            <button
              type="button"
              onClick={onAbortBatch}
              className="inline-flex items-center gap-2 rounded-lg border border-[#B91C1C] bg-white px-4 py-2 text-sm font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop Batch
            </button>
          ) : (
            <button
              type="button"
              onClick={onRunBatch}
              disabled={!canRun}
              className="inline-flex items-center gap-2 rounded-lg bg-[#8C5828] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#73461E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5828]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Run 8 Renders
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
