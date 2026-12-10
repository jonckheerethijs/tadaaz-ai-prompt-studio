import {ImagePlus, Trash2, Upload} from 'lucide-react';
import {useRef, useState, type ChangeEvent, type DragEvent} from 'react';
import type {ImageAsset} from '../types.ts';
import {fileToImageAsset} from '../utils/imageFiles.ts';

interface ImageSlotCardProps {
  title: string;
  helperText: string;
  asset: ImageAsset | null;
  onChange: (asset: ImageAsset | null) => void;
  aspectNote?: string;
}

export function ImageSlotCard({
  title,
  helperText,
  asset,
  onChange,
  aspectNote,
}: ImageSlotCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const decoded = await fileToImageAsset(file);
      onChange(decoded);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void handleFile(file);
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-[#1C1917]">{title}</span>
        {aspectNote && (
          <span className="font-mono text-xs text-[#6B655E] tabular-nums">{aspectNote}</span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        className="sr-only"
        aria-label={`Upload ${title}`}
      />

      {asset ? (
        <div className="overflow-hidden rounded-lg border border-[#E5E0D8] bg-white">
          <div className="flex items-center gap-3 p-3">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded border border-[#E5E0D8] bg-[#F3EFEA]">
              <img
                src={asset.dataUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-sm font-medium text-[#1C1917]">{asset.fileName}</p>
              <p className="font-mono text-xs text-[#6B655E] tabular-nums">
                {asset.width} × {asset.height} px
                <span aria-hidden="true"> · </span>
                {asset.rawRatio.toFixed(2)}
              </p>
              <div className="flex items-center gap-3 pt-0.5">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C5828] hover:text-[#73461E] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadError(null);
                    onChange(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B655E] hover:text-[#B91C1C] whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5828] ${
            isDragging
              ? 'border-[#8C5828] bg-[#F3EFEA]'
              : 'border-[#D4CDC2] bg-white hover:border-[#8C5828]/70 hover:bg-[#FAF8F5]'
          }`}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#F3EFEA] text-[#6B655E]">
            <ImagePlus className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#1C1917]">Drop image or browse</p>
            <p className="text-xs text-[#6B655E]">{helperText}</p>
          </div>
        </div>
      )}

      {uploadError && (
        <p className="text-xs font-medium text-[#B91C1C]" role="alert">
          {uploadError}
        </p>
      )}
    </div>
  );
}
