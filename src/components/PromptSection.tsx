import {BookmarkPlus, Check, X} from 'lucide-react';
import {useState} from 'react';
import type {PromptPreset} from '../types.ts';

interface PromptSectionProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  presets: PromptPreset[];
  selectedPresetId: string | null;
  onSelectPreset: (presetId: string | null) => void;
  onSaveNewPreset: (name: string) => void;
  onUpdatePreset: (presetId: string) => void;
  rows?: number;
}

export function PromptSection({
  label,
  placeholder,
  value,
  onChange,
  presets,
  selectedPresetId,
  onSelectPreset,
  onSaveNewPreset,
  onUpdatePreset,
  rows = 4,
}: PromptSectionProps) {
  const [isSavingNew, setIsSavingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [justUpdated, setJustUpdated] = useState(false);

  const activePreset = presets.find((p) => p.id === selectedPresetId) || null;
  const isModified = activePreset ? activePreset.content !== value : false;

  const handleConfirmSaveNew = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onSaveNewPreset(trimmed);
    setNewName('');
    setIsSavingNew(false);
  };

  const handleUpdateCurrent = () => {
    if (!activePreset) return;
    onUpdatePreset(activePreset.id);
    setJustUpdated(true);
    setTimeout(() => setJustUpdated(false), 1500);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <label className="text-sm font-medium text-[#1C1917]">{label}</label>

        <div className="flex items-center gap-2">
          <select
            aria-label={`${label} preset selector`}
            value={selectedPresetId || ''}
            onChange={(e) => onSelectPreset(e.target.value || null)}
            className="max-w-[170px] truncate rounded-md border border-[#E5E0D8] bg-white px-2.5 py-1 text-xs text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#8C5828]"
          >
            <option value="">Custom prompt</option>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>

          {activePreset && isModified && (
            <button
              type="button"
              onClick={handleUpdateCurrent}
              className="rounded-md border border-[#E5E0D8] bg-white px-2 py-1 text-xs font-medium text-[#8C5828] hover:bg-[#F3EFEA] whitespace-nowrap shrink-0"
              title="Overwrite selected preset"
            >
              Update
            </button>
          )}

          {justUpdated && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#166534]">
              <Check className="h-3.5 w-3.5" />
              Saved
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              setIsSavingNew((prev) => !prev);
              setNewName('');
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[#E5E0D8] bg-white px-2 py-1 text-xs font-medium text-[#57534E] hover:text-[#1C1917] whitespace-nowrap shrink-0"
            title="Save as new preset"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </div>

      {isSavingNew && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E5E0D8] bg-[#F3EFEA] p-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleConfirmSaveNew();
              }
              if (e.key === 'Escape') {
                setIsSavingNew(false);
              }
            }}
            placeholder="Preset name..."
            autoFocus
            className="min-w-0 flex-1 rounded border border-[#E5E0D8] bg-white px-2.5 py-1 text-xs text-[#1C1917] placeholder:text-[#78716C] focus-visible:outline-2 focus-visible:outline-[#8C5828]"
          />
          <button
            type="button"
            onClick={handleConfirmSaveNew}
            disabled={!newName.trim()}
            className="rounded bg-[#8C5828] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#73461E] disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setIsSavingNew(false)}
            aria-label="Cancel saving preset"
            className="rounded p-1 text-[#6B655E] hover:text-[#1C1917]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full resize-y rounded-lg border border-[#E5E0D8] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1917] placeholder:text-[#78716C] focus-visible:border-[#8C5828] focus-visible:outline-none"
      />
    </div>
  );
}
