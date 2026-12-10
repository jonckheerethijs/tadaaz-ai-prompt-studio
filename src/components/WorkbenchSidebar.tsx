import {RotateCcw} from 'lucide-react';
import {
  IMAGE_MODELS,
  type ApiProvider,
  type GeminiImageModelId,
  type ImageAsset,
  type ImageResolution,
  type LabelLocale,
  type PromptMode,
  type PromptPreset,
} from '../types.ts';
import {matchCustomerAspectRatio} from '../utils/aspectRatio.ts';
import {ImageSlotCard} from './ImageSlotCard.tsx';
import {PromptSection} from './PromptSection.tsx';

interface WorkbenchSidebarProps {
  model: GeminiImageModelId;
  onModelChange: (model: GeminiImageModelId) => void;
  apiProvider: ApiProvider;
  onApiProviderChange: (provider: ApiProvider) => void;
  vertexConfigured: boolean;
  imageSize: ImageResolution;
  onImageSizeChange: (size: ImageResolution) => void;
  promptMode: PromptMode;
  onPromptModeChange: (mode: PromptMode) => void;
  labelLocale: LabelLocale;
  onLabelLocaleChange: (locale: LabelLocale) => void;
  allowFallback: boolean;
  onAllowFallbackChange: (allow: boolean) => void;
  referenceImage: ImageAsset | null;
  onReferenceImageChange: (asset: ImageAsset | null) => void;
  customerImage: ImageAsset | null;
  onCustomerImageChange: (asset: ImageAsset | null) => void;
  systemPrompt: string;
  onSystemPromptChange: (value: string) => void;
  productPrompt: string;
  onProductPromptChange: (value: string) => void;
  presets: PromptPreset[];
  selectedSystemPresetId: string | null;
  onSelectSystemPreset: (id: string | null) => void;
  selectedProductPresetId: string | null;
  onSelectProductPreset: (id: string | null) => void;
  onSavePreset: (type: 'system' | 'product', name: string, content: string) => void;
  onUpdatePreset: (id: string, content: string) => void;
  onResetWorkspace: () => void;
}

const RESOLUTIONS: ImageResolution[] = ['1K', '2K', '4K'];

export function WorkbenchSidebar({
  model,
  onModelChange,
  apiProvider,
  onApiProviderChange,
  vertexConfigured,
  imageSize,
  onImageSizeChange,
  promptMode,
  onPromptModeChange,
  labelLocale,
  onLabelLocaleChange,
  allowFallback,
  onAllowFallbackChange,
  referenceImage,
  onReferenceImageChange,
  customerImage,
  onCustomerImageChange,
  systemPrompt,
  onSystemPromptChange,
  productPrompt,
  onProductPromptChange,
  presets,
  selectedSystemPresetId,
  onSelectSystemPreset,
  selectedProductPresetId,
  onSelectProductPreset,
  onSavePreset,
  onUpdatePreset,
  onResetWorkspace,
}: WorkbenchSidebarProps) {
  const activeModelMeta =
    IMAGE_MODELS.find((m) => m.id === model) || IMAGE_MODELS[0];

  const ratioMatch = matchCustomerAspectRatio(
    customerImage?.width,
    customerImage?.height,
    model,
  );

  const systemPresets = presets.filter((p) => p.type === 'system');
  const productPresets = presets.filter((p) => p.type === 'product');

  return (
    <aside className="w-full shrink-0 border-b border-[#E5E0D8] bg-[#FAF8F5] lg:w-[410px] lg:border-r lg:border-b-0">
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#1C1917]">
            Test Configuration
          </h2>
          <button
            type="button"
            onClick={onResetWorkspace}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B655E] hover:text-[#1C1917] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Inputs
          </button>
        </div>

        {/* Model & Output Ratio */}
        <div className="space-y-3 border-t border-[#E5E0D8] pt-5">
          <div className="space-y-1.5">
            <label
              htmlFor="model-select"
              className="block text-sm font-medium text-[#1C1917]"
            >
              Image Model
            </label>
            <select
              id="model-select"
              value={model}
              onChange={(e) => onModelChange(e.target.value as GeminiImageModelId)}
              className="w-full rounded-lg border border-[#E5E0D8] bg-white px-3 py-2 text-sm font-medium text-[#1C1917] focus-visible:border-[#8C5828] focus-visible:outline-none"
            >
              {IMAGE_MODELS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-[#6B655E]">{activeModelMeta.subtitle}</p>
          </div>

          {activeModelMeta.supportsResolution && (
            <div className="flex items-center justify-between gap-4 pt-1">
              <span className="text-sm font-medium text-[#1C1917]">
                Resolution
              </span>
              <div
                className="inline-flex rounded-lg border border-[#E5E0D8] bg-[#F3EFEA] p-0.5"
                role="group"
                aria-label="Output resolution"
              >
                {RESOLUTIONS.map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => onImageSizeChange(res)}
                    className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      imageSize === res
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#6B655E] hover:text-[#1C1917]'
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 border-t border-[#E5E0D8] pt-3 text-xs">
            <span className="font-medium text-[#57534E]">Output Aspect Ratio</span>
            <span className="font-mono text-[#1C1917] tabular-nums">
              {customerImage
                ? `${ratioMatch.matchedRatio} (from customer photo${
                    ratioMatch.deltaPercent > 0
                      ? `, ${ratioMatch.deltaPercent}% snap`
                      : ''
                  })`
                : '1:1 (default)'}
            </span>
          </div>
        </div>

        {/* Up to 2 Images */}
        <div className="space-y-4 border-t border-[#E5E0D8] pt-5">
          <ImageSlotCard
            title="Reference Image"
            helperText="Optional template or reference scene (sent first)"
            asset={referenceImage}
            onChange={onReferenceImageChange}
          />

          <ImageSlotCard
            title="Customer Uploaded Image"
            helperText="Optional customer photo — locks output aspect ratio"
            asset={customerImage}
            onChange={onCustomerImageChange}
            aspectNote={
              customerImage ? `Matched ${ratioMatch.matchedRatio}` : 'Ratio 1:1'
            }
          />
        </div>

        {/* Dual Prompts */}
        <div className="space-y-5 border-t border-[#E5E0D8] pt-5">
          <PromptSection
            label="System Prompt"
            placeholder="Define global behavior, preservation rules, lighting discipline, and constraints..."
            value={systemPrompt}
            onChange={onSystemPromptChange}
            presets={systemPresets}
            selectedPresetId={selectedSystemPresetId}
            onSelectPreset={onSelectSystemPreset}
            onSaveNewPreset={(name) => onSavePreset('system', name, systemPrompt)}
            onUpdatePreset={(id) => onUpdatePreset(id, systemPrompt)}
            rows={4}
          />

          <PromptSection
            label="Product Prompt"
            placeholder="Describe the exact product change, placement, material, or modification..."
            value={productPrompt}
            onChange={onProductPromptChange}
            presets={productPresets}
            selectedPresetId={selectedProductPresetId}
            onSelectPreset={onSelectProductPreset}
            onSaveNewPreset={(name) =>
              onSavePreset('product', name, productPrompt)
            }
            onUpdatePreset={(id) => onUpdatePreset(id, productPrompt)}
            rows={4}
          />
        </div>

        {/* Production Pipeline Parity Settings */}
        <div className="space-y-3 border-t border-[#E5E0D8] pt-5">
          <h3 className="text-xs font-semibold text-[#57534E]">
            Production Pipeline Options
          </h3>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#57534E]">API Backend</span>
              <div className="inline-flex rounded-lg border border-[#E5E0D8] bg-[#F3EFEA] p-0.5">
                <button
                  type="button"
                  onClick={() => onApiProviderChange('gemini_api')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    apiProvider === 'gemini_api'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#6B655E] hover:text-[#1C1917]'
                  }`}
                >
                  Gemini API
                </button>
                <button
                  type="button"
                  onClick={() => onApiProviderChange('vertex_ai')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    apiProvider === 'vertex_ai'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#6B655E] hover:text-[#1C1917]'
                  }`}
                >
                  Vertex AI
                </button>
              </div>
            </div>
            {apiProvider === 'vertex_ai' && !vertexConfigured && (
              <p className="text-[11px] text-[#B45309]">
                Secret Vertex_AI_API_KEY not active yet — restart or check Settings &gt; Secrets.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#57534E]">Prompt Delivery</span>
            <div className="inline-flex rounded-lg border border-[#E5E0D8] bg-[#F3EFEA] p-0.5">
              <button
                type="button"
                onClick={() => onPromptModeChange('combined')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  promptMode === 'combined'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#6B655E] hover:text-[#1C1917]'
                }`}
              >
                Combined (Prod)
              </button>
              <button
                type="button"
                onClick={() => onPromptModeChange('system_instruction')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  promptMode === 'system_instruction'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#6B655E] hover:text-[#1C1917]'
                }`}
              >
                System Instruction
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#57534E]">Image Part Labels</span>
            <div className="inline-flex rounded-lg border border-[#E5E0D8] bg-[#F3EFEA] p-0.5">
              <button
                type="button"
                onClick={() => onLabelLocaleChange('nl')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  labelLocale === 'nl'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#6B655E] hover:text-[#1C1917]'
                }`}
              >
                NL (Prod)
              </button>
              <button
                type="button"
                onClick={() => onLabelLocaleChange('en')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  labelLocale === 'en'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#6B655E] hover:text-[#1C1917]'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 pt-0.5">
            <span className="text-xs text-[#57534E]">
              Allow fallback chain on 503/errors
            </span>
            <input
              type="checkbox"
              checked={allowFallback}
              onChange={(e) => onAllowFallbackChange(e.target.checked)}
              className="h-4 w-4 rounded border-[#D4CDC2] accent-[#8C5828]"
            />
          </label>
        </div>
      </div>
    </aside>
  );
}
