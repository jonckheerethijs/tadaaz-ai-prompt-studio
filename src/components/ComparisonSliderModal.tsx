import {ChevronLeft, ChevronRight, Download, MoveHorizontal, X} from 'lucide-react';
import {useCallback, useEffect, useRef, useState, type PointerEvent} from 'react';
import type {ImageAsset, RenderSlot, RenderVote} from '../types.ts';
import {aspectRatioToCss, formatDuration} from '../utils/aspectRatio.ts';
import {VoteControl} from './VoteControl.tsx';

interface ComparisonSliderModalProps {
  isOpen: boolean;
  onClose: () => void;
  renders: RenderSlot[];
  activeSlotIndex: number;
  onSelectSlot: (index: number) => void;
  customerImage: ImageAsset | null;
  referenceImage: ImageAsset | null;
  matchedAspectRatio: string;
  modelLabel: string;
  onDownloadSlot: (slot: RenderSlot) => void;
  onVoteSlot: (slotIndex: number, vote: RenderVote | null) => void;
}

export function ComparisonSliderModal({
  isOpen,
  onClose,
  renders,
  activeSlotIndex,
  onSelectSlot,
  customerImage,
  referenceImage,
  matchedAspectRatio,
  modelLabel,
  onDownloadSlot,
  onVoteSlot,
}: ComparisonSliderModalProps) {
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const activeSlot = renders[activeSlotIndex] || renders[0];
  const beforeAsset = customerImage || referenceImage;
  const beforeLabel = customerImage
    ? 'Before · Customer Image'
    : referenceImage
      ? 'Before · Reference Image'
      : null;

  const completedIndices = renders
    .filter((r) => r.status === 'success' && r.imageDataUrl)
    .map((r) => r.index);

  const stepSlot = useCallback(
    (direction: -1 | 1) => {
      if (completedIndices.length === 0) return;
      const currentPos = completedIndices.indexOf(activeSlotIndex);
      if (currentPos === -1) {
        onSelectSlot(completedIndices[0]);
        return;
      }
      const nextPos =
        (currentPos + direction + completedIndices.length) %
        completedIndices.length;
      onSelectSlot(completedIndices[nextPos]);
    },
    [activeSlotIndex, completedIndices, onSelectSlot],
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepSlot(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepSlot(1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, stepSlot]);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(0, Math.min(100, pct)));
  }, []);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!beforeAsset) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !beforeAsset) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsDragging(false);
    }
  };

  if (!isOpen || !activeSlot) return null;

  const slotLabel = String(activeSlot.index + 1).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/75 p-4 backdrop-blur-xs md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Before and after render comparison"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#E5E0D8] bg-[#FAF8F5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E0D8] bg-white px-6 py-3.5">
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-[#1C1917]">
              {beforeAsset
                ? `Render ${slotLabel} vs. ${
                    customerImage ? 'Customer Image' : 'Reference Image'
                  }`
                : `Render ${slotLabel} Inspection`}
            </h3>
            <p className="font-mono text-xs text-[#6B655E] tabular-nums">
              {activeSlot.actualModel || modelLabel}
              <span aria-hidden="true"> · </span>
              Ratio {matchedAspectRatio}
              <span aria-hidden="true"> · </span>
              {formatDuration(activeSlot.durationMs)}
              {activeSlot.estimatedCost !== null &&
                activeSlot.estimatedCost > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    ${activeSlot.estimatedCost.toFixed(4)}
                  </>
                )}
              {beforeAsset && (
                <>
                  <span aria-hidden="true"> · </span>
                  Split {Math.round(splitPercent)}%
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeSlot.status === 'success' && activeSlot.imageDataUrl && (
              <div className="mr-1">
                <VoteControl
                  slotLabel={slotLabel}
                  value={activeSlot.vote ?? null}
                  onChange={(nextVote) => onVoteSlot(activeSlot.index, nextVote)}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => stepSlot(-1)}
              disabled={completedIndices.length <= 1}
              aria-label="Previous render"
              className="rounded-lg border border-[#E5E0D8] bg-white p-2 text-[#57534E] hover:bg-[#F3EFEA] hover:text-[#1C1917] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepSlot(1)}
              disabled={completedIndices.length <= 1}
              aria-label="Next render"
              className="rounded-lg border border-[#E5E0D8] bg-white p-2 text-[#57534E] hover:bg-[#F3EFEA] hover:text-[#1C1917] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {activeSlot.imageDataUrl && (
              <button
                type="button"
                onClick={() => onDownloadSlot(activeSlot)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFEA] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison"
              className="rounded-lg border border-[#E5E0D8] bg-white p-2 text-[#57534E] hover:bg-[#F3EFEA] hover:text-[#1C1917]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Comparison Stage */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto bg-[#F3EFEA] p-4 md:p-6">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{aspectRatio: aspectRatioToCss(matchedAspectRatio)}}
            className={`relative max-h-[60vh] w-auto max-w-full select-none overflow-hidden rounded-lg border border-[#D4CDC2] bg-white ${
              beforeAsset ? 'cursor-ew-resize touch-none' : ''
            }`}
          >
            {/* After layer: Generated Render */}
            {activeSlot.imageDataUrl ? (
              <img
                src={activeSlot.imageDataUrl}
                alt={`Generated render ${slotLabel}`}
                referrerPolicy="no-referrer"
                draggable={false}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-8 text-sm text-[#6B655E]">
                Render {slotLabel} unavailable
              </div>
            )}

            {/* Before layer: Customer (or Reference) Image clipped to splitPercent */}
            {beforeAsset && (
              <div
                style={{clipPath: `inset(0 ${100 - splitPercent}% 0 0)`}}
                className="pointer-events-none absolute inset-0 bg-white"
              >
                <img
                  src={beforeAsset.dataUrl}
                  alt={beforeLabel || 'Original image'}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="h-full w-full object-contain"
                />
              </div>
            )}

            {/* Corner labels with measured scrim */}
            {beforeAsset && beforeLabel && (
              <div className="pointer-events-none absolute top-3 left-3 rounded bg-[#1C1917]/75 px-2.5 py-1 text-xs font-medium text-white">
                {beforeLabel}
              </div>
            )}
            <div className="pointer-events-none absolute top-3 right-3 rounded bg-[#1C1917]/75 px-2.5 py-1 text-xs font-medium text-white">
              After · Render {slotLabel}
            </div>

            {/* Draggable divider line + handle */}
            {beforeAsset && (
              <div
                style={{left: `${splitPercent}%`}}
                className="pointer-events-none absolute inset-y-0 -translate-x-1/2"
              >
                <div className="h-full w-[2px] bg-[#8C5828] shadow-sm" />
                <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-[#8C5828] text-white shadow-md">
                  <MoveHorizontal className="h-4 w-4" />
                </div>
              </div>
            )}
          </div>

          {/* Accessible fine-tune slider control */}
          {beforeAsset && (
            <div className="mt-4 flex w-full max-w-md items-center gap-3">
              <span className="text-xs font-medium text-[#57534E] whitespace-nowrap">
                Before
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(splitPercent)}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                aria-label="Before and after split percentage"
                className="h-1.5 flex-1 cursor-pointer accent-[#8C5828]"
              />
              <span className="text-xs font-medium text-[#57534E] whitespace-nowrap">
                After
              </span>
            </div>
          )}

          {activeSlot.modelTextResponse && (
            <p className="mt-3 max-w-2xl text-center text-xs text-[#57534E]">
              Model note: {activeSlot.modelTextResponse}
            </p>
          )}
        </div>

        {/* 8-Render Filmstrip Switcher */}
        <div className="border-t border-[#E5E0D8] bg-white px-6 py-3.5">
          <div className="flex items-center justify-between gap-4 pb-2">
            <span className="text-xs font-medium text-[#57534E]">
              Switch render slot (Arrow Left / Right)
            </span>
            <span className="font-mono text-xs text-[#6B655E] tabular-nums">
              Slot {slotLabel} / 08
            </span>
          </div>
          <div className="grid grid-cols-8 gap-2">
            {renders.map((slot) => {
              const isSelected = slot.index === activeSlotIndex;
              const num = String(slot.index + 1).padStart(2, '0');
              const isReady = slot.status === 'success' && Boolean(slot.imageDataUrl);
              return (
                <button
                  key={slot.index}
                  type="button"
                  disabled={!isReady}
                  onClick={() => onSelectSlot(slot.index)}
                  className={`group relative overflow-hidden rounded-md border transition-colors ${
                    isSelected
                      ? 'border-[#8C5828] ring-2 ring-[#8C5828]/25'
                      : 'border-[#E5E0D8] hover:border-[#8C5828]/60'
                  } ${!isReady ? 'cursor-not-allowed opacity-45' : ''}`}
                >
                  <div className="aspect-square w-full bg-[#F3EFEA]">
                    {slot.imageDataUrl ? (
                      <img
                        src={slot.imageDataUrl}
                        alt={`Render ${num}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-mono text-xs text-[#78716C]">
                        {num}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between border-t border-[#E5E0D8] bg-white px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                    <span className="text-[#57534E]">{num}</span>
                    {slot.vote === 'good' && (
                      <span className="font-semibold text-[#15803D]">+1</span>
                    )}
                    {slot.vote === 'medium' && (
                      <span className="font-semibold text-[#57534E]">0</span>
                    )}
                    {slot.vote === 'bad' && (
                      <span className="font-semibold text-[#B91C1C]">-1</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
