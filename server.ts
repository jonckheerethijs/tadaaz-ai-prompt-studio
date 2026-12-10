import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {
  GoogleGenAI,
  HarmBlockThreshold,
  HarmCategory,
  Modality,
  type GenerateContentConfig,
  type Part,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const COOLDOWN_MS = 60_000;
const MODEL_TIMEOUT_MS = 45_000; // 45s per attempt so stalled calls recover quickly
const COOLDOWN_UNAVAILABLE_MS = 2 * COOLDOWN_MS; // 120s matching production
const TRANSIENT_RETRIES_PER_MODEL = 1;

const ALLOWED_MODELS = new Set([
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-3',
  'gemini-3-pro-image',
]);

const FALLBACK_CHAIN = [
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-3',
  'gemini-3-pro-image',
];

const MODEL_PRICES: Record<string, {in: number; out: number}> = {
  'gemini-3.1-flash-lite-image': {in: 0.25, out: 30.0},
  'gemini-nano-banana-3': {in: 0.25, out: 60.0},
  'gemini-3-pro-image': {in: 2.0, out: 120.0},
};

const STANDARD_ASPECT_RATIOS = new Set([
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '21:9',
]);

const EXTENDED_ASPECT_RATIOS = new Set(['1:4', '1:8', '4:1', '8:1']);
const ALLOWED_IMAGE_SIZES = new Set(['1K', '2K', '4K']);
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const BLOCKING_FINISH_REASONS = new Set([
  'IMAGE_SAFETY',
  'RECITATION',
  'SAFETY',
  'PROHIBITED_CONTENT',
  'IMAGE_OTHER',
]);

// Per-model health cooldown tracker (mirrors production cooldown behavior)
const modelCooldownUntil = new Map<string, number>();

interface ImagePayload {
  data: string;
  mimeType: string;
}

type ApiProvider = 'gemini_api' | 'vertex_ai';

interface RenderRequestBody {
  model?: string;
  apiProvider?: ApiProvider;
  systemPrompt?: string;
  productPrompt?: string;
  aspectRatio?: string;
  imageSize?: string;
  referenceImage?: ImagePayload | null;
  customerImage?: ImagePayload | null;
  promptMode?: 'combined' | 'system_instruction';
  labelLocale?: 'nl' | 'en';
  noFallback?: boolean;
  slotIndex?: number;
}

function getVertexApiKey(): string | undefined {
  const key = process.env.Vertex_AI_API_KEY || process.env.VERTEX_AI_API_KEY;
  if (!key || key === 'MY_VERTEX_AI_API_KEY') return undefined;
  return key.trim();
}

function getGenAIClient(apiProvider: ApiProvider): GoogleGenAI {
  if (apiProvider === 'vertex_ai') {
    const vertexKey = getVertexApiKey();
    if (!vertexKey) {
      throw new Error(
        'Vertex_AI_API_KEY is not configured. Add Vertex_AI_API_KEY in Settings > Secrets.',
      );
    }
    return new GoogleGenAI({
      vertexai: true,
      apiKey: vertexKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Select or add a paid Gemini API key in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractBase64AndMime(input: ImagePayload): {data: string; mimeType: string} {
  let rawData = input.data.trim();
  let mimeType = (input.mimeType || 'image/png').toLowerCase();

  const dataUrlMatch = /^data:([^;]+);base64,(.+)$/s.exec(rawData);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    rawData = dataUrlMatch[2];
  }

  if (mimeType === 'image/jpg') {
    mimeType = 'image/jpeg';
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(`Unsupported image MIME type: ${mimeType}`);
  }

  return {data: rawData, mimeType};
}

function estimateGeminiCost(
  modelName: string,
  usageMetadata?: {promptTokenCount?: number; candidatesTokenCount?: number},
): number {
  const price = MODEL_PRICES[modelName];
  if (!price || !usageMetadata) return 0;
  const inputTokens = usageMetadata.promptTokenCount ?? 0;
  const outputTokens = usageMetadata.candidatesTokenCount ?? 0;
  return (inputTokens * price.in + outputTokens * price.out) / 1_000_000;
}

function isCoolingDown(modelName: string): boolean {
  const until = modelCooldownUntil.get(modelName);
  return Boolean(until && until > Date.now());
}

function extractErrorDetails(err: unknown): {
  status: number;
  message: string;
  is503Or429: boolean;
  isTimeout: boolean;
} {
  const errorObj = err as {
    status?: number;
    code?: number;
    name?: string;
    message?: string;
  };
  const rawMessage =
    errorObj?.message || (typeof err === 'string' ? err : 'Image generation request failed.');
  let message = rawMessage;
  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {error?: {message?: string}};
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // Keep original message if not valid JSON
    }
  }
  const status =
    typeof errorObj?.status === 'number'
      ? errorObj.status
      : typeof errorObj?.code === 'number'
        ? errorObj.code
        : 500;

  const is503Or429 =
    status === 503 ||
    status === 429 ||
    message.includes('503') ||
    message.includes('UNAVAILABLE') ||
    message.includes('RESOURCE_EXHAUSTED');

  const isTimeout =
    errorObj?.name === 'AbortError' ||
    errorObj?.name === 'APIConnectionTimeoutError' ||
    /timeout|timed out|aborted/i.test(message);

  if (message.includes('PERMISSION_DENIED') || rawMessage.includes('PERMISSION_DENIED') || status === 403) {
    const detail = message.replace(/\s+/g, ' ').trim();
    const isVertexIam = detail.includes('aiplatform.endpoints.predict');
    return {
      status: 403,
      message: isVertexIam
        ? `Vertex AI permission denied (403): Grant the "Vertex AI User" (roles/aiplatform.user) IAM role to the service account bound to your Vertex_AI_API_KEY, or create a Vertex Express API key. (${detail})`
        : detail
          ? `Permission denied (403): ${detail}`
          : 'Permission denied (403). Check API key restrictions and enabled APIs in Google Cloud / Settings > Secrets.',
      is503Or429,
      isTimeout,
    };
  }
  if (
    message.includes('API_KEY_INVALID') ||
    message.includes('GEMINI_API_KEY is not configured') ||
    message.includes('Vertex_AI_API_KEY is not configured')
  ) {
    return {
      status: 400,
      message,
      is503Or429,
      isTimeout,
    };
  }
  if (is503Or429) {
    const detail = message.replace(/\s+/g, ' ').trim().slice(0, 140);
    return {
      status: status === 429 ? 429 : 503,
      message: detail
        ? `Model busy or rate-limited (${status}): ${detail}`
        : 'Model high demand or quota reached (429/503). Retry this slot or allow fallback.',
      is503Or429: true,
      isTimeout,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message,
    is503Or429,
    isTimeout,
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({limit: '50mb'}));
  app.use(
    (
      err: {status?: number; type?: string; message?: string},
      _req: Request,
      res: Response,
      next: express.NextFunction,
    ) => {
      if (err) {
        const status = err.status || (err.type === 'entity.too.large' ? 413 : 400);
        res.status(status).json({
          error:
            err.type === 'entity.too.large'
              ? 'Uploaded images exceed the server payload limit.'
              : err.message || 'Invalid request payload.',
        });
        return;
      }
      next();
    },
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    const cooldowns: Record<string, number> = {};
    const now = Date.now();
    for (const [model, until] of modelCooldownUntil.entries()) {
      if (until > now) {
        cooldowns[model] = Math.ceil((until - now) / 1000);
      }
    }
    res.json({
      ok: true,
      cooldowns,
      vertexConfigured: Boolean(getVertexApiKey()),
    });
  });

  app.post('/api/render', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    let clientDisconnected = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    try {
      const body = (req.body || {}) as RenderRequestBody;
      const requestedModel = body.model || 'gemini-3.1-flash-lite-image';
      const apiProvider: ApiProvider =
        body.apiProvider === 'vertex_ai' ? 'vertex_ai' : 'gemini_api';
      const noFallback = body.noFallback !== false; // default strict single-model testing
      const promptMode = body.promptMode || 'combined';
      const labelLocale = body.labelLocale || 'nl';

      if (!ALLOWED_MODELS.has(requestedModel)) {
        res.status(400).json({error: `Unsupported model selected: ${requestedModel}`});
        return;
      }

      const systemPrompt = (body.systemPrompt ?? '').trim();
      const productPrompt = (body.productPrompt ?? '').trim();
      const hasReference = Boolean(body.referenceImage?.data);
      const hasCustomer = Boolean(body.customerImage?.data);

      if (!productPrompt && !systemPrompt && !hasReference && !hasCustomer) {
        res.status(400).json({
          error: 'Provide at least a prompt or an uploaded image before running renders.',
        });
        return;
      }

      const combinedPromptText =
        promptMode === 'combined'
          ? [systemPrompt, productPrompt].filter(Boolean).join('\n\n')
          : productPrompt;

      // Build multimodal parts matching production structure:
      // Reference image first (labeled), then Customer image (labeled when Reference is also present), then prompt text.
      const parts: Part[] = [];
      if (hasReference && body.referenceImage) {
        const refImg = extractBase64AndMime(body.referenceImage);
        parts.push({
          text:
            labelLocale === 'nl'
              ? 'Referentieafbeelding:'
              : 'Reference image:',
        });
        parts.push({
          inlineData: {
            mimeType: refImg.mimeType,
            data: refImg.data,
          },
        });
      }

      if (hasCustomer && body.customerImage) {
        const custImg = extractBase64AndMime(body.customerImage);
        if (hasReference) {
          parts.push({
            text:
              labelLocale === 'nl'
                ? 'Foto van de klant:'
                : 'Customer photo:',
          });
        }
        parts.push({
          inlineData: {
            mimeType: custImg.mimeType,
            data: custImg.data,
          },
        });
      }

      parts.push({
        text:
          combinedPromptText ||
          'Generate the modified output image following the attached image inputs.',
      });

      const candidatesToTry = noFallback
        ? [requestedModel]
        : [
            requestedModel,
            ...FALLBACK_CHAIN.filter((m) => m !== requestedModel),
          ].filter((m) => !isCoolingDown(m));

      if (candidatesToTry.length === 0) {
        res.status(200).json({
          success: false,
          upstreamStatus: 503,
          error: 'All models are currently in cooldown after transient errors. Retry shortly or switch to strict mode.',
          model: requestedModel,
          durationMs: Date.now() - startedAt,
        });
        return;
      }

      const ai = getGenAIClient(apiProvider);
      let lastFailure: {status: number; message: string; model: string} | null = null;

      for (const modelName of candidatesToTry) {
        if (clientDisconnected) return;
        const attemptStart = Date.now();

        let aspectRatio = body.aspectRatio || '1:1';
        const isValidRatio =
          STANDARD_ASPECT_RATIOS.has(aspectRatio) ||
          (modelName === 'gemini-nano-banana-3' &&
            EXTENDED_ASPECT_RATIOS.has(aspectRatio));
        if (!isValidRatio) {
          aspectRatio = '1:1';
        }

        const imageConfig: {aspectRatio: string; imageSize?: string} = {
          aspectRatio,
        };
        if (
          (modelName === 'gemini-nano-banana-3' ||
            modelName === 'gemini-3-pro-image') &&
          body.imageSize &&
          ALLOWED_IMAGE_SIZES.has(body.imageSize)
        ) {
          imageConfig.imageSize = body.imageSize;
        } else if (
          modelName === 'gemini-nano-banana-3' ||
          modelName === 'gemini-3-pro-image'
        ) {
          imageConfig.imageSize = '1K';
        }

        const config: GenerateContentConfig = {
          httpOptions: {timeout: MODEL_TIMEOUT_MS},
          responseModalities: [Modality.IMAGE],
          imageConfig,
          safetySettings: [
            {
              category: HarmCategory.HARM_CATEGORY_HARASSMENT,
              threshold: HarmBlockThreshold.BLOCK_NONE,
            },
            {
              category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
              threshold: HarmBlockThreshold.BLOCK_NONE,
            },
            {
              category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
              threshold: HarmBlockThreshold.BLOCK_NONE,
            },
            {
              category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
              threshold: HarmBlockThreshold.BLOCK_NONE,
            },
          ],
        };

        if (promptMode === 'system_instruction' && systemPrompt) {
          config.systemInstruction = systemPrompt;
        }

        let modelSucceeded = false;
        for (
          let retryIdx = 0;
          retryIdx <= TRANSIENT_RETRIES_PER_MODEL;
          retryIdx++
        ) {
          if (clientDisconnected) return;
          if (retryIdx > 0) {
            const jitterMs = 800 + Math.floor(Math.random() * 800);
            await new Promise((r) => setTimeout(r, jitterMs));
            if (clientDisconnected) return;
          }

          try {
            const response = await ai.models.generateContent({
              model: modelName,
              contents: [{role: 'user', parts}],
              config,
            });

            const durationMs = Date.now() - attemptStart;
            const estimatedCost = estimateGeminiCost(
              modelName,
              response.usageMetadata,
            );

            if (response.promptFeedback?.blockReason) {
              const reason = response.promptFeedback.blockReason;
              res.status(200).json({
                success: false,
                upstreamStatus: 400,
                error: `Prompt blocked (${reason})`,
                errorType: 'blocked',
                blockReason: reason,
                model: modelName,
                durationMs,
                estimatedCost,
              });
              return;
            }

            const candidate = response.candidates?.[0];
            const candidateParts = candidate?.content?.parts ?? [];
            let imageDataUrl: string | null = null;
            const textNotes: string[] = [];

            for (const part of candidateParts) {
              if (part.thought) continue;
              if (part.inlineData?.data && !imageDataUrl) {
                const mime = part.inlineData.mimeType ?? 'image/png';
                imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
              } else if (part.text) {
                textNotes.push(part.text.trim());
              }
            }

            if (imageDataUrl) {
              modelSucceeded = true;
              res.json({
                success: true,
                imageDataUrl,
                modelTextResponse: textNotes.join('\n').trim() || null,
                durationMs,
                estimatedCost,
                inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
                outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
                aspectRatio,
                model: modelName,
                apiProvider,
                usedFallback: modelName !== requestedModel,
              });
              return;
            }

            const finishReason = candidate?.finishReason;
            if (finishReason && BLOCKING_FINISH_REASONS.has(finishReason)) {
              res.status(200).json({
                success: false,
                upstreamStatus: 400,
                error: `Image blocked (${finishReason})`,
                errorType: 'image_safety',
                blockReason: finishReason,
                model: modelName,
                durationMs,
                estimatedCost,
              });
              return;
            }

            throw new Error(
              textNotes.length > 0
                ? `Model returned text without image: ${textNotes.join(' ')}`
                : `No image generated in response (${finishReason || 'UNKNOWN'})`,
            );
          } catch (err) {
            const details = extractErrorDetails(err);
            lastFailure = {
              status: details.status,
              message: details.message,
              model: modelName,
            };

            const isNonRetryableClientError =
              details.status === 400 || details.status === 403;
            const canRetrySameModel =
              !isNonRetryableClientError &&
              retryIdx < TRANSIENT_RETRIES_PER_MODEL;

            if (canRetrySameModel) {
              continue;
            }

            if (!noFallback) {
              if (details.is503Or429) {
                modelCooldownUntil.set(
                  modelName,
                  Date.now() + COOLDOWN_UNAVAILABLE_MS,
                );
              } else if (!details.isTimeout) {
                modelCooldownUntil.set(modelName, Date.now() + COOLDOWN_MS);
              }
            }
            if (isNonRetryableClientError) {
              break;
            }
          }
        }
        if (modelSucceeded || lastFailure?.status === 400 || lastFailure?.status === 403) {
          break;
        }
      }

      res.status(200).json({
        success: false,
        upstreamStatus: lastFailure?.status || 503,
        error: lastFailure?.message || 'Image generation failed.',
        model: lastFailure?.model || requestedModel,
        durationMs: Date.now() - startedAt,
      });
    } catch (err) {
      if (clientDisconnected) return;
      const details = extractErrorDetails(err);
      res.status(200).json({
        success: false,
        upstreamStatus: details.status,
        error: details.message,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Prompt & Variance Studio listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
