import {ArrowUpRight, Plus, RotateCcw, Search, Trash2} from 'lucide-react';
import {useMemo, useState} from 'react';
import type {PromptPreset} from '../types.ts';

interface PresetsViewProps {
  presets: PromptPreset[];
  onCreatePreset: (type: 'system' | 'product', name: string, content: string) => void;
  onDeletePreset: (id: string) => void;
  onApplyPresetToWorkbench: (preset: PromptPreset) => void;
  onResetToCsvDefaults: () => void;
}

export function PresetsView({
  presets,
  onCreatePreset,
  onDeletePreset,
  onApplyPresetToWorkbench,
  onResetToCsvDefaults,
}: PresetsViewProps) {
  const [type, setType] = useState<'system' | 'product'>('system');
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [query, setQuery] = useState('');

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return presets;
    return presets.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.content.toLowerCase().includes(q),
    );
  }, [presets, query]);

  const systemPresets = filteredPresets.filter((p) => p.type === 'system');
  const productPresets = filteredPresets.filter((p) => p.type === 'product');

  const handleCreate = () => {
    if (!name.trim() || !content.trim()) return;
    onCreatePreset(type, name.trim(), content.trim());
    setName('');
    setContent('');
  };

  const renderGroup = (title: string, items: PromptPreset[]) => (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between border-b border-[#E5E0D8] pb-2">
        <h2 className="font-display text-base font-semibold text-[#1C1917]">
          {title}
        </h2>
        <span className="font-mono text-xs text-[#6B655E] tabular-nums">
          {items.length} saved
        </span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-[#E5E0D8] bg-white p-5 text-sm text-[#6B655E]">
          No matching presets in this category.
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((preset) => (
            <article
              key={preset.id}
              className="rounded-lg border border-[#E5E0D8] bg-white p-4"
            >
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-sm font-semibold text-[#1C1917]">
                  {preset.name}
                </h3>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onApplyPresetToWorkbench(preset)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5E0D8] bg-white px-2.5 py-1 text-xs font-medium text-[#8C5828] hover:bg-[#F3EFEA]"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    Use in Workbench
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    aria-label={`Delete preset ${preset.name}`}
                    className="rounded-md border border-[#E5E0D8] bg-white p-1.5 text-[#6B655E] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-[#57534E]">
                {preset.content}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <main className="mx-auto max-w-[1200px] px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D8] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917]">
            Prompt Preset Library
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            Manage reusable System Prompts and Product Prompts loaded from your
            CSVs and saved in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetToCsvDefaults}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] hover:bg-[#F3EFEA] hover:text-[#1C1917] whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reload CSV Defaults
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="space-y-4 rounded-xl border border-[#E5E0D8] bg-white p-5">
            <h2 className="font-display text-base font-semibold text-[#1C1917]">
              Create New Preset
            </h2>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#57534E]">
                Prompt Type
              </span>
              <div className="inline-flex rounded-lg border border-[#E5E0D8] bg-[#F3EFEA] p-0.5">
                <button
                  type="button"
                  onClick={() => setType('system')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    type === 'system'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#6B655E] hover:text-[#1C1917]'
                  }`}
                >
                  System Prompt
                </button>
                <button
                  type="button"
                  onClick={() => setType('product')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    type === 'product'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#6B655E] hover:text-[#1C1917]'
                  }`}
                >
                  Product Prompt
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="preset-name"
                className="block text-xs font-medium text-[#57534E]"
              >
                Preset Name
              </label>
              <input
                id="preset-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., TA1188-2600099"
                className="w-full rounded-lg border border-[#E5E0D8] bg-white px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus-visible:border-[#8C5828] focus-visible:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="preset-content"
                className="block text-xs font-medium text-[#57534E]"
              >
                Prompt Text
              </label>
              <textarea
                id="preset-content"
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write the prompt template..."
                className="w-full rounded-lg border border-[#E5E0D8] bg-white px-3 py-2 text-sm leading-relaxed text-[#1C1917] placeholder:text-[#78716C] focus-visible:border-[#8C5828] focus-visible:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleCreate}
              disabled={!name.trim() || !content.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#8C5828] px-4 py-2 text-sm font-medium text-white hover:bg-[#73461E] disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              Save Preset
            </button>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-7">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search presets by ID or prompt text..."
              className="w-full rounded-lg border border-[#E5E0D8] bg-white py-2 pr-3 pl-9 text-sm text-[#1C1917] placeholder:text-[#78716C] focus-visible:border-[#8C5828] focus-visible:outline-none"
            />
          </div>

          {renderGroup('System Prompts', systemPresets)}
          {renderGroup('Product Prompts', productPresets)}
        </div>
      </div>
    </main>
  );
}
