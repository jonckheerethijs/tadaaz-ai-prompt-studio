export type GeminiImageModelId =
  | 'gemini-3.1-flash-lite-image'
  | 'gemini-nano-banana-3'
  | 'gemini-3-pro-image';

export type ImageResolution = '1K' | '2K' | '4K';
export type PromptMode = 'combined' | 'system_instruction';
export type LabelLocale = 'nl' | 'en';
export type ApiProvider = 'gemini_api' | 'vertex_ai';

export interface ModelOption {
  id: GeminiImageModelId;
  label: string;
  subtitle: string;
  supportsResolution: boolean;
  supportsExtendedRatios: boolean;
  priceInPerMillion: number;
  priceOutPerMillion: number;
}

export const IMAGE_MODELS: ModelOption[] = [
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'Gemini 3.1 Flash Lite Image',
    subtitle: 'Primary fast editor · $0.25/1M in · $30/1M out',
    supportsResolution: false,
    supportsExtendedRatios: false,
    priceInPerMillion: 0.25,
    priceOutPerMillion: 30.0,
  },
  {
    id: 'gemini-nano-banana-3',
    label: 'Gemini Nano Banana 3',
    subtitle: 'High-fidelity 1K/2K/4K & extended ratios · $0.25/1M in · $60/1M out',
    supportsResolution: true,
    supportsExtendedRatios: true,
    priceInPerMillion: 0.25,
    priceOutPerMillion: 60.0,
  },
  {
    id: 'gemini-3-pro-image',
    label: 'Gemini 3 Pro Image',
    subtitle: 'Pro synthesis with 1K/2K/4K control · $2/1M in · $120/1M out',
    supportsResolution: true,
    supportsExtendedRatios: false,
    priceInPerMillion: 2.0,
    priceOutPerMillion: 120.0,
  },
];

export interface ImageAsset {
  dataUrl: string;
  thumbDataUrl?: string;
  mimeType: string;
  fileName: string;
  width: number;
  height: number;
  rawRatio: number;
}

export type RenderSlotStatus = 'idle' | 'running' | 'success' | 'error';
export type RenderVote = 'good' | 'medium' | 'bad';

export interface RenderSlot {
  index: number;
  status: RenderSlotStatus;
  imageDataUrl: string | null;
  thumbDataUrl?: string | null;
  modelTextResponse: string | null;
  durationMs: number | null;
  estimatedCost: number | null;
  actualModel: string | null;
  blockReason: string | null;
  errorMessage: string | null;
  vote?: RenderVote | null;
}

export interface PromptPreset {
  id: string;
  type: 'system' | 'product';
  name: string;
  content: string;
  updatedAt: number;
}

export interface TestRun {
  id: string;
  createdAt: number;
  model: GeminiImageModelId;
  apiProvider?: ApiProvider;
  imageSize: ImageResolution;
  matchedAspectRatio: string;
  promptMode: PromptMode;
  labelLocale: LabelLocale;
  allowFallback: boolean;
  systemPrompt: string;
  productPrompt: string;
  systemPresetName?: string | null;
  productPresetName?: string | null;
  referenceImage: ImageAsset | null;
  customerImage: ImageAsset | null;
  renders: RenderSlot[];
}

export interface TestRunSummary {
  id: string;
  createdAt: number;
  model: GeminiImageModelId;
  apiProvider?: ApiProvider;
  matchedAspectRatio: string;
  systemPrompt: string;
  productPrompt: string;
  systemPresetName?: string | null;
  productPresetName?: string | null;
  successCount: number;
  goodCount: number;
  mediumCount: number;
  badCount: number;
  votedCount: number;
  netScore: number;
  totalCost: number;
  referenceThumbUrl: string | null;
  customerThumbUrl: string | null;
  renderThumbUrls: (string | null)[];
}

export type ActiveView = 'workbench' | 'scoreboard' | 'history' | 'presets';
