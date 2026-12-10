import type {RenderVote} from '../types.ts';

interface VoteControlProps {
  value: RenderVote | null | undefined;
  onChange: (nextVote: RenderVote | null) => void;
  compact?: boolean;
  slotLabel?: string;
}

const OPTIONS: {
  id: RenderVote;
  label: string;
  compactLabel: string;
  scoreText: string;
  activeClass: string;
}[] = [
  {
    id: 'bad',
    label: 'Bad',
    compactLabel: 'Bad',
    scoreText: '-1',
    activeClass:
      'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] font-semibold',
  },
  {
    id: 'medium',
    label: 'Medium',
    compactLabel: 'Med',
    scoreText: '0',
    activeClass:
      'border-[#D4CDC2] bg-[#F3EFEA] text-[#1C1917] font-semibold',
  },
  {
    id: 'good',
    label: 'Good',
    compactLabel: 'Good',
    scoreText: '+1',
    activeClass:
      'border-[#86EFAC] bg-[#F0FDF4] text-[#15803D] font-semibold',
  },
];

export function VoteControl({
  value,
  onChange,
  compact = false,
  slotLabel,
}: VoteControlProps) {
  return (
    <div
      role="group"
      aria-label={
        slotLabel ? `Rate render ${slotLabel}` : 'Rate generated render'
      }
      className={
        compact
          ? 'grid grid-cols-3 gap-1.5'
          : 'inline-flex items-center gap-1.5'
      }
    >
      {OPTIONS.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(isActive ? null : opt.id)}
            className={`inline-flex items-center justify-center gap-1 rounded-md border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5828] ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
            } ${
              isActive
                ? opt.activeClass
                : 'border-[#E5E0D8] bg-white text-[#57534E] hover:border-[#D4CDC2] hover:bg-[#FAF8F5] hover:text-[#1C1917]'
            }`}
          >
            <span>{compact ? opt.compactLabel : opt.label}</span>
            <span className="font-mono text-[10px] opacity-80 tabular-nums">
              {opt.scoreText}
            </span>
          </button>
        );
      })}
    </div>
  );
}
