import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ComparisonSliderModal} from './components/ComparisonSliderModal.tsx';
import {PresetsView} from './components/PresetsView.tsx';
import {RunHistoryView} from './components/RunHistoryView.tsx';
import {ScoreboardView} from './components/ScoreboardView.tsx';
import {TopBar} from './components/TopBar.tsx';
import {VarianceGrid} from './components/VarianceGrid.tsx';
import {WorkbenchSidebar} from './components/WorkbenchSidebar.tsx';
import {
  IMAGE_MODELS,
  type ActiveView,
  type ApiProvider,
  type GeminiImageModelId,
  type ImageAsset,
  type ImageResolution,
  type LabelLocale,
  type PromptMode,
  type PromptPreset,
  type RenderSlot,
  type RenderVote,
  type TestRun,
  type TestRunSummary,
} from './types.ts';
import {matchCustomerAspectRatio} from './utils/aspectRatio.ts';
import {fetchDefaultCsvPresets} from './utils/csvPresets.ts';
import {
  createThumbnailDataUrl,
  ensureCompactImageAsset,
  extractBase64Payload,
} from './utils/imageFiles.ts';
import {
  computeVoteStats,
  resolvePresetNameForPrompt,
  type CombinationScoreRow,
} from './utils/scoring.ts';
import {
  clearAllTestRuns,
  deleteTestRun,
  hasSavedDraft,
  hasSavedPresets,
  loadDraft,
  loadPresets,
  loadTestRunById,
  loadTestRunSummaries,
  resetAllRunVotes,
  saveDraft,
  savePresets,
  saveTestRun,
  updateRunSlotVote,
} from './utils/storage.ts';

function createIdleSlots(): RenderSlot[] {
  return Array.from({length: 8}, (_, index) => ({
    index,
    status: 'idle',
    imageDataUrl: null,
    modelTextResponse: null,
    durationMs: null,
    estimatedCost: null,
    actualModel: null,
    blockReason: null,
    errorMessage: null,
    vote: null,
  }));
}

function toRunSummary(run: TestRun): TestRunSummary {
  const renders = Array.isArray(run.renders) ? run.renders : [];
  const voteStats = computeVoteStats(renders);
  return {
    id: run.id,
    createdAt: run.createdAt,
    model: run.model,
    apiProvider: run.apiProvider || 'gemini_api',
    matchedAspectRatio: run.matchedAspectRatio || '1:1',
    systemPrompt: run.systemPrompt || '',
    productPrompt: run.productPrompt || '',
    systemPresetName: run.systemPresetName ?? null,
    productPresetName: run.productPresetName ?? null,
    successCount: renders.filter(
      (r) => r?.status === 'success' && Boolean(r?.imageDataUrl),
    ).length,
    ...voteStats,
    totalCost: renders.reduce((acc, r) => acc + (r?.estimatedCost ?? 0), 0),
    referenceThumbUrl:
      run.referenceImage?.thumbDataUrl || run.referenceImage?.dataUrl || null,
    customerThumbUrl:
      run.customerImage?.thumbDataUrl || run.customerImage?.dataUrl || null,
    renderThumbUrls: renders.map(
      (r) => r?.thumbDataUrl || r?.imageDataUrl || null,
    ),
  };
}

interface ComparisonTarget {
  runId: string | null;
  renders: RenderSlot[];
  activeSlotIndex: number;
  customerImage: ImageAsset | null;
  referenceImage: ImageAsset | null;
  matchedAspectRatio: string;
  modelLabel: string;
}

export default function App() {
  const initialDraft = useMemo(() => loadDraft(), []);
  const hadDraftAtMount = useMemo(() => hasSavedDraft(), []);

  const [activeView, setActiveView] = useState<ActiveView>('workbench');
  const [model, setModel] = useState<GeminiImageModelId>(initialDraft.model);
  const [apiProvider, setApiProvider] = useState<ApiProvider>(
    initialDraft.apiProvider,
  );
  const [vertexConfigured, setVertexConfigured] = useState(false);
  const [imageSize, setImageSize] = useState<ImageResolution>(
    initialDraft.imageSize,
  );
  const [promptMode, setPromptMode] = useState<PromptMode>(
    initialDraft.promptMode,
  );
  const [labelLocale, setLabelLocale] = useState<LabelLocale>(
    initialDraft.labelLocale,
  );
  const [allowFallback, setAllowFallback] = useState<boolean>(
    initialDraft.allowFallback,
  );
  const [systemPrompt, setSystemPrompt] = useState(initialDraft.systemPrompt);
  const [productPrompt, setProductPrompt] = useState(
    initialDraft.productPrompt,
  );
  const [selectedSystemPresetId, setSelectedSystemPresetId] = useState<
    string | null
  >(initialDraft.selectedSystemPresetId);
  const [selectedProductPresetId, setSelectedProductPresetId] = useState<
    string | null
  >(initialDraft.selectedProductPresetId);

  const [referenceImage, setReferenceImage] = useState<ImageAsset | null>(null);
  const [customerImage, setCustomerImage] = useState<ImageAsset | null>(null);

  const [presets, setPresets] = useState<PromptPreset[]>(() => loadPresets());
  const [runs, setRuns] = useState<TestRunSummary[]>([]);

  const [renders, setRenders] = useState<RenderSlot[]>(() => createIdleSlots());
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeBatchRatio, setActiveBatchRatio] = useState<string>('1:1');
  const [activeBatchModel, setActiveBatchModel] =
    useState<GeminiImageModelId>(initialDraft.model);
  const [activeBatchCustomer, setActiveBatchCustomer] =
    useState<ImageAsset | null>(null);
  const [activeBatchReference, setActiveBatchReference] =
    useState<ImageAsset | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const [comparison, setComparison] = useState<ComparisonTarget | null>(null);

  const batchAbortRef = useRef<AbortController | null>(null);
  const earlyVotesByRunRef = useRef<Record<string, (RenderVote | null)[]>>({});

  useEffect(() => {
    void loadTestRunSummaries().then(setRuns);
    void fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {vertexConfigured?: boolean} | null) => {
        if (data && typeof data.vertexConfigured === 'boolean') {
          setVertexConfigured(data.vertexConfigured);
        }
      })
      .catch(() => {
        // Ignore transient health check errors
      });
  }, []);

  useEffect(() => {
    if (hasSavedPresets()) return;
    let active = true;
    void fetchDefaultCsvPresets()
      .then((loaded) => {
        if (!active || loaded.length === 0) return;
        setPresets(loaded);
        savePresets(loaded);
        if (!hadDraftAtMount) {
          const firstSys = loaded.find((p) => p.type === 'system');
          const firstProd = loaded.find((p) => p.type === 'product');
          if (firstSys) {
            setSystemPrompt(firstSys.content);
            setSelectedSystemPresetId(firstSys.id);
          }
          if (firstProd) {
            setProductPrompt(firstProd.content);
            setSelectedProductPresetId(firstProd.id);
          }
        }
      })
      .catch(() => {
        // Ignore if CSV fetch fails offline
      });
    return () => {
      active = false;
    };
  }, [hadDraftAtMount]);

  const handleResetPresetsToCsv = useCallback(async () => {
    const loaded = await fetchDefaultCsvPresets();
    setPresets(loaded);
    savePresets(loaded);
    const firstSys = loaded.find((p) => p.type === 'system');
    const firstProd = loaded.find((p) => p.type === 'product');
    if (firstSys) {
      setSystemPrompt(firstSys.content);
      setSelectedSystemPresetId(firstSys.id);
    }
    if (firstProd) {
      setProductPrompt(firstProd.content);
      setSelectedProductPresetId(firstProd.id);
    }
  }, []);

  useEffect(() => {
    saveDraft({
      model,
      apiProvider,
      imageSize,
      promptMode,
      labelLocale,
      allowFallback,
      systemPrompt,
      productPrompt,
      selectedSystemPresetId,
      selectedProductPresetId,
    });
  }, [
    apiProvider,
    model,
    imageSize,
    promptMode,
    labelLocale,
    allowFallback,
    systemPrompt,
    productPrompt,
    selectedSystemPresetId,
    selectedProductPresetId,
  ]);

  const liveRatioMatch = useMemo(
    () =>
      matchCustomerAspectRatio(
        customerImage?.width,
        customerImage?.height,
        model,
      ),
    [customerImage?.width, customerImage?.height, model],
  );

  const canRun = Boolean(
    productPrompt.trim() ||
      systemPrompt.trim() ||
      referenceImage ||
      customerImage,
  );

  const hasAnyAttempt = renders.some((r) => r.status !== 'idle');
  const displayedRatio = hasAnyAttempt
    ? activeBatchRatio
    : liveRatioMatch.matchedRatio;
  const displayedModelId = hasAnyAttempt ? activeBatchModel : model;
  const displayedModelLabel =
    IMAGE_MODELS.find((m) => m.id === displayedModelId)?.label ||
    displayedModelId;

  const executeSingleRender = useCallback(
    async (
      slotIndex: number,
      payload: {
        model: GeminiImageModelId;
        apiProvider: ApiProvider;
        imageSize: ImageResolution;
        promptMode: PromptMode;
        labelLocale: LabelLocale;
        allowFallback: boolean;
        systemPrompt: string;
        productPrompt: string;
        aspectRatio: string;
        referenceImage: ImageAsset | null;
        customerImage: ImageAsset | null;
      },
      signal?: AbortSignal,
    ): Promise<RenderSlot> => {
      const timeoutController = new AbortController();
      let timedOut = false;
      const onParentAbort = () => timeoutController.abort();
      if (signal) {
        if (signal.aborted) {
          timeoutController.abort();
        } else {
          signal.addEventListener('abort', onParentAbort, {once: true});
        }
      }
      const timerId = window.setTimeout(() => {
        timedOut = true;
        timeoutController.abort();
      }, 95_000);

      try {
        const res = await fetch('/api/render', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: timeoutController.signal,
          body: JSON.stringify({
            slotIndex,
            model: payload.model,
            apiProvider: payload.apiProvider,
            imageSize: payload.imageSize,
            promptMode: payload.promptMode,
            labelLocale: payload.labelLocale,
            noFallback: !payload.allowFallback,
            systemPrompt: payload.systemPrompt,
            productPrompt: payload.productPrompt,
            aspectRatio: payload.aspectRatio,
            referenceImage: payload.referenceImage
              ? extractBase64Payload(payload.referenceImage.dataUrl)
              : null,
            customerImage: payload.customerImage
              ? extractBase64Payload(payload.customerImage.dataUrl)
              : null,
          }),
        });

        const rawText = await res.text();
        let data: {
          imageDataUrl?: string;
          modelTextResponse?: string | null;
          durationMs?: number;
          estimatedCost?: number;
          model?: string;
          blockReason?: string;
          error?: string;
        } = {};

        if (rawText) {
          try {
            data = JSON.parse(rawText) as typeof data;
          } catch {
            const plainSnippet = rawText
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 180);
            data = {
              error: plainSnippet
                ? `Server returned HTTP ${res.status}: ${plainSnippet}`
                : `Server returned HTTP ${res.status} (non-JSON response).`,
            };
          }
        }

        if (!res.ok || !data.imageDataUrl) {
          return {
            index: slotIndex,
            status: 'error',
            imageDataUrl: null,
            modelTextResponse: null,
            durationMs: data.durationMs ?? null,
            estimatedCost: data.estimatedCost ?? null,
            actualModel: data.model ?? null,
            blockReason: data.blockReason ?? null,
            errorMessage: data.error || `Request failed (${res.status})`,
          };
        }

        return {
          index: slotIndex,
          status: 'success',
          imageDataUrl: data.imageDataUrl,
          modelTextResponse: data.modelTextResponse ?? null,
          durationMs: data.durationMs ?? null,
          estimatedCost: data.estimatedCost ?? null,
          actualModel: data.model ?? null,
          blockReason: null,
          errorMessage: null,
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return {
            index: slotIndex,
            status: 'error',
            imageDataUrl: null,
            modelTextResponse: null,
            durationMs: null,
            estimatedCost: null,
            actualModel: null,
            blockReason: null,
            errorMessage: timedOut
              ? 'Request timed out (95s). Retry this slot.'
              : 'Cancelled',
          };
        }
        return {
          index: slotIndex,
          status: 'error',
          imageDataUrl: null,
          modelTextResponse: null,
          durationMs: null,
          estimatedCost: null,
          actualModel: null,
          blockReason: null,
          errorMessage:
            err instanceof Error ? err.message : 'Network error during render.',
        };
      } finally {
        window.clearTimeout(timerId);
        if (signal) {
          signal.removeEventListener('abort', onParentAbort);
        }
      }
    },
    [],
  );

  const handleAbortBatch = useCallback(() => {
    batchAbortRef.current?.abort();
    batchAbortRef.current = null;
    setIsRunning(false);
  }, []);

  const handleRunBatch = useCallback(async () => {
    if (!canRun) return;

    batchAbortRef.current?.abort();
    const controller = new AbortController();
    batchAbortRef.current = controller;

    try {
      setActiveView('workbench');
      setBatchError(null);
      setIsRunning(true);

      const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const snapshotRatio = liveRatioMatch.matchedRatio || '1:1';
      const snapshotModel = model;
      const snapshotProvider = apiProvider;
      const snapshotImageSize = imageSize;
      const snapshotPromptMode = promptMode;
      const snapshotLabelLocale = labelLocale;
      const snapshotAllowFallback = allowFallback;
      const snapshotSystem = systemPrompt;
      const snapshotProduct = productPrompt;
      const snapshotSystemPresetName = resolvePresetNameForPrompt(
        snapshotSystem,
        'system',
        presets,
        selectedSystemPresetId,
      );
      const snapshotProductPresetName = resolvePresetNameForPrompt(
        snapshotProduct,
        'product',
        presets,
        selectedProductPresetId,
      );
      const [snapshotRef, snapshotCust] = await Promise.all([
        ensureCompactImageAsset(referenceImage),
        ensureCompactImageAsset(customerImage),
      ]);

      earlyVotesByRunRef.current[runId] = Array(8).fill(null);

      setActiveRunId(runId);
      setActiveBatchRatio(snapshotRatio);
      setActiveBatchModel(snapshotModel);
      setActiveBatchReference(snapshotRef);
      setActiveBatchCustomer(snapshotCust);

      const runningSlots: RenderSlot[] = Array.from({length: 8}, (_, index) => ({
        index,
        status: 'running',
        imageDataUrl: null,
        modelTextResponse: null,
        durationMs: null,
        estimatedCost: null,
        actualModel: null,
        blockReason: null,
        errorMessage: null,
        vote: null,
      }));
      setRenders(runningSlots);

      const latestSlots: RenderSlot[] = [...runningSlots];
      const queue = [0, 1, 2, 3, 4, 5, 6, 7];
      const concurrency = 4;

      const runWorker = async () => {
        while (queue.length > 0) {
          if (controller.signal.aborted) return;
          const slotIndex = queue.shift();
          if (slotIndex === undefined) return;

          const result = await executeSingleRender(
            slotIndex,
            {
              model: snapshotModel,
              apiProvider: snapshotProvider,
              imageSize: snapshotImageSize,
              promptMode: snapshotPromptMode,
              labelLocale: snapshotLabelLocale,
              allowFallback: snapshotAllowFallback,
              systemPrompt: snapshotSystem,
              productPrompt: snapshotProduct,
              aspectRatio: snapshotRatio,
              referenceImage: snapshotRef,
              customerImage: snapshotCust,
            },
            controller.signal,
          );

          const currentEarlyVote =
            earlyVotesByRunRef.current[runId]?.[slotIndex] ?? null;
          const resultWithVote: RenderSlot = {
            ...result,
            vote: result.status === 'success' ? currentEarlyVote : null,
          };

          latestSlots[slotIndex] = resultWithVote;
          setRenders((prev) =>
            prev.map((slot) =>
              slot.index === slotIndex ? resultWithVote : slot,
            ),
          );
        }
      };

      await Promise.all(Array.from({length: concurrency}, () => runWorker()));

      const earlyVotes = earlyVotesByRunRef.current[runId] || [];
      delete earlyVotesByRunRef.current[runId];

      const hasAnyResult = latestSlots.some((s) => s.status === 'success');
      if (hasAnyResult) {
        const [refThumb, custThumb, renderThumbs] = await Promise.all([
          snapshotRef
            ? createThumbnailDataUrl(snapshotRef.dataUrl)
            : Promise.resolve(null),
          snapshotCust
            ? createThumbnailDataUrl(snapshotCust.dataUrl)
            : Promise.resolve(null),
          Promise.all(
            latestSlots.map((slot) =>
              slot.imageDataUrl
                ? createThumbnailDataUrl(slot.imageDataUrl)
                : Promise.resolve(null),
            ),
          ),
        ]);

        const slotsWithThumbs = latestSlots.map((slot, idx) => ({
          ...slot,
          thumbDataUrl: renderThumbs[idx],
          vote:
            slot.status === 'success'
              ? (earlyVotes[idx] ?? slot.vote ?? null)
              : null,
        }));

        const completedRun: TestRun = {
          id: runId,
          createdAt: Date.now(),
          model: snapshotModel,
          apiProvider: snapshotProvider,
          imageSize: snapshotImageSize,
          matchedAspectRatio: snapshotRatio,
          promptMode: snapshotPromptMode,
          labelLocale: snapshotLabelLocale,
          allowFallback: snapshotAllowFallback,
          systemPrompt: snapshotSystem,
          productPrompt: snapshotProduct,
          systemPresetName: snapshotSystemPresetName,
          productPresetName: snapshotProductPresetName,
          referenceImage: snapshotRef
            ? {...snapshotRef, thumbDataUrl: refThumb || undefined}
            : null,
          customerImage: snapshotCust
            ? {...snapshotCust, thumbDataUrl: custThumb || undefined}
            : null,
          renders: slotsWithThumbs,
        };

        try {
          await saveTestRun(completedRun);
          const summary = toRunSummary(completedRun);
          setRuns((prev) => [
            summary,
            ...prev.filter((r) => r.id !== summary.id),
          ]);
        } catch {
          setBatchError(
            'Renders completed, but saving this run to browser storage failed.',
          );
        }
      }
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'Unable to start render batch.',
      );
    } finally {
      if (batchAbortRef.current === controller) {
        batchAbortRef.current = null;
        setIsRunning(false);
      }
    }
  }, [
    allowFallback,
    apiProvider,
    canRun,
    customerImage,
    executeSingleRender,
    imageSize,
    labelLocale,
    liveRatioMatch.matchedRatio,
    model,
    presets,
    productPrompt,
    promptMode,
    referenceImage,
    selectedProductPresetId,
    selectedSystemPresetId,
    systemPrompt,
  ]);

  const handleRetrySlot = useCallback(
    async (slotIndex: number) => {
      setRenders((prev) =>
        prev.map((s) =>
          s.index === slotIndex
            ? {
                ...s,
                status: 'running',
                errorMessage: null,
                blockReason: null,
                vote: null,
              }
            : s,
        ),
      );

      const savedRun = activeRunId ? await loadTestRunById(activeRunId) : null;
      const retryModel = savedRun ? savedRun.model : activeBatchModel;
      const retryProvider = savedRun
        ? savedRun.apiProvider || apiProvider
        : apiProvider;
      const retryImageSize = savedRun ? savedRun.imageSize : imageSize;
      const retryPromptMode = savedRun
        ? savedRun.promptMode || promptMode
        : promptMode;
      const retryLabelLocale = savedRun
        ? savedRun.labelLocale || labelLocale
        : labelLocale;
      const retryAllowFallback = savedRun
        ? Boolean(savedRun.allowFallback)
        : allowFallback;
      const retryRatio = savedRun
        ? savedRun.matchedAspectRatio || '1:1'
        : activeBatchRatio;
      const retrySystem = savedRun ? savedRun.systemPrompt : systemPrompt;
      const retryProduct = savedRun ? savedRun.productPrompt : productPrompt;
      const retryRef = savedRun ? savedRun.referenceImage : activeBatchReference;
      const retryCust = savedRun ? savedRun.customerImage : activeBatchCustomer;

      const result = await executeSingleRender(slotIndex, {
        model: retryModel,
        apiProvider: retryProvider,
        imageSize: retryImageSize,
        promptMode: retryPromptMode,
        labelLocale: retryLabelLocale,
        allowFallback: retryAllowFallback,
        systemPrompt: retrySystem,
        productPrompt: retryProduct,
        aspectRatio: retryRatio,
        referenceImage: retryRef,
        customerImage: retryCust,
      });

      const thumbDataUrl = result.imageDataUrl
        ? await createThumbnailDataUrl(result.imageDataUrl)
        : null;
      const slotWithThumb: RenderSlot = {...result, thumbDataUrl, vote: null};

      setRenders((prev) => {
        const updated = prev.map((s) =>
          s.index === slotIndex ? slotWithThumb : s,
        );
        if (savedRun) {
          const updatedRun: TestRun = {...savedRun, renders: updated};
          void saveTestRun(updatedRun)
            .then(() => {
              const summary = toRunSummary(updatedRun);
              setRuns((oldRuns) =>
                oldRuns.map((r) => (r.id === summary.id ? summary : r)),
              );
            })
            .catch(() => {
              // Ignore background storage failure on single-slot retry
            });
        }
        return updated;
      });
    },
    [
      activeBatchCustomer,
      activeBatchModel,
      activeBatchRatio,
      activeBatchReference,
      activeRunId,
      allowFallback,
      apiProvider,
      executeSingleRender,
      imageSize,
      labelLocale,
      productPrompt,
      promptMode,
      systemPrompt,
    ],
  );

  const handleVoteSlot = useCallback(
    (slotIndex: number, nextVote: RenderVote | null, explicitRunId?: string | null) => {
      const targetRunId =
        explicitRunId !== undefined ? explicitRunId : activeRunId;

      if (targetRunId && earlyVotesByRunRef.current[targetRunId]) {
        earlyVotesByRunRef.current[targetRunId][slotIndex] = nextVote;
      }

      if (!targetRunId || targetRunId === activeRunId) {
        setRenders((prev) =>
          prev.map((slot) =>
            slot.index === slotIndex &&
            slot.status === 'success' &&
            slot.imageDataUrl
              ? {...slot, vote: nextVote}
              : slot,
          ),
        );
      }

      setComparison((prev) => {
        if (!prev) return null;
        if (targetRunId && prev.runId && prev.runId !== targetRunId) {
          return prev;
        }
        return {
          ...prev,
          renders: prev.renders.map((slot) =>
            slot.index === slotIndex &&
            slot.status === 'success' &&
            slot.imageDataUrl
              ? {...slot, vote: nextVote}
              : slot,
          ),
        };
      });

      if (targetRunId) {
        void updateRunSlotVote(targetRunId, slotIndex, nextVote)
          .then((updatedRun) => {
            if (!updatedRun) return;
            const summary = toRunSummary(updatedRun);
            setRuns((prev) =>
              prev.map((r) => (r.id === summary.id ? summary : r)),
            );
          })
          .catch(() => {
            // Ignore transient storage errors on vote update
          });
      }
    },
    [activeRunId],
  );

  const handleDownloadSlot = useCallback((slot: RenderSlot) => {
    if (!slot.imageDataUrl) return;
    const extMatch = /^data:image\/([a-z0-9+]+);/i.exec(slot.imageDataUrl);
    const ext = extMatch?.[1] === 'jpeg' ? 'jpg' : extMatch?.[1] || 'png';
    const num = String(slot.index + 1).padStart(2, '0');
    const a = document.createElement('a');
    a.href = slot.imageDataUrl;
    a.download = `variance-render-${num}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const handleDownloadAll = useCallback(() => {
    const completed = renders.filter(
      (r) => r.status === 'success' && r.imageDataUrl,
    );
    completed.forEach((slot, idx) => {
      setTimeout(() => {
        handleDownloadSlot(slot);
      }, idx * 140);
    });
  }, [handleDownloadSlot, renders]);

  const handleSelectSystemPreset = (id: string | null) => {
    setSelectedSystemPresetId(id);
    if (!id) return;
    const found = presets.find((p) => p.id === id);
    if (found) setSystemPrompt(found.content);
  };

  const handleSelectProductPreset = (id: string | null) => {
    setSelectedProductPresetId(id);
    if (!id) return;
    const found = presets.find((p) => p.id === id);
    if (found) setProductPrompt(found.content);
  };

  const handleSavePreset = (
    type: 'system' | 'product',
    name: string,
    content: string,
  ) => {
    const created: PromptPreset = {
      id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      name,
      content,
      updatedAt: Date.now(),
    };
    const next = [created, ...presets];
    setPresets(next);
    savePresets(next);
    if (type === 'system') {
      setSelectedSystemPresetId(created.id);
    } else {
      setSelectedProductPresetId(created.id);
    }
  };

  const handleUpdatePreset = (id: string, content: string) => {
    const next = presets.map((p) =>
      p.id === id ? {...p, content, updatedAt: Date.now()} : p,
    );
    setPresets(next);
    savePresets(next);
  };

  const handleDeletePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    savePresets(next);
    if (selectedSystemPresetId === id) setSelectedSystemPresetId(null);
    if (selectedProductPresetId === id) setSelectedProductPresetId(null);
  };

  const handleApplyPresetToWorkbench = (preset: PromptPreset) => {
    if (preset.type === 'system') {
      setSystemPrompt(preset.content);
      setSelectedSystemPresetId(preset.id);
    } else {
      setProductPrompt(preset.content);
      setSelectedProductPresetId(preset.id);
    }
    setActiveView('workbench');
  };

  const handleLoadRunIntoWorkbench = async (runId: string) => {
    const run = await loadTestRunById(runId);
    if (!run) {
      setBatchError('Saved run could not be loaded from browser storage.');
      return;
    }
    batchAbortRef.current?.abort();
    setIsRunning(false);
    setModel(run.model || 'gemini-3.1-flash-lite-image');
    setApiProvider(run.apiProvider || 'gemini_api');
    setImageSize(run.imageSize || '1K');
    setPromptMode(run.promptMode || 'combined');
    setLabelLocale(run.labelLocale || 'nl');
    setAllowFallback(Boolean(run.allowFallback));
    const loadedSystem = run.systemPrompt || '';
    const loadedProduct = run.productPrompt || '';
    setSystemPrompt(loadedSystem);
    setProductPrompt(loadedProduct);
    const matchedSys = presets.find(
      (p) => p.type === 'system' && p.content.trim() === loadedSystem.trim(),
    );
    const matchedProd = presets.find(
      (p) => p.type === 'product' && p.content.trim() === loadedProduct.trim(),
    );
    setSelectedSystemPresetId(matchedSys?.id ?? null);
    setSelectedProductPresetId(matchedProd?.id ?? null);
    setReferenceImage(run.referenceImage || null);
    setCustomerImage(run.customerImage || null);
    setRenders(
      Array.isArray(run.renders) && run.renders.length === 8
        ? run.renders
        : createIdleSlots(),
    );
    setActiveRunId(run.id);
    setActiveBatchRatio(run.matchedAspectRatio || '1:1');
    setActiveBatchModel(run.model || 'gemini-3.1-flash-lite-image');
    setActiveBatchReference(run.referenceImage || null);
    setActiveBatchCustomer(run.customerImage || null);
    setBatchError(null);
    setActiveView('workbench');
  };

  const handleLoadCombinationFromScoreboard = (row: CombinationScoreRow) => {
    setApiProvider(row.apiProvider);
    setSystemPrompt(row.systemPrompt);
    setProductPrompt(row.productPrompt);
    const matchedSys = presets.find(
      (p) =>
        p.type === 'system' &&
        (p.content.trim() === row.systemPrompt.trim() ||
          (row.systemIsPreset && p.name === row.systemLabel)),
    );
    const matchedProd = presets.find(
      (p) =>
        p.type === 'product' &&
        (p.content.trim() === row.productPrompt.trim() ||
          (row.productIsPreset && p.name === row.productLabel)),
    );
    setSelectedSystemPresetId(matchedSys?.id ?? null);
    setSelectedProductPresetId(matchedProd?.id ?? null);
    setActiveView('workbench');
  };

  const handleResetAllScores = async () => {
    await resetAllRunVotes();
    earlyVotesByRunRef.current = {};
    setRenders((prev) => prev.map((slot) => ({...slot, vote: null})));
    setComparison((prev) =>
      prev
        ? {
            ...prev,
            renders: prev.renders.map((slot) => ({...slot, vote: null})),
          }
        : null,
    );
    setRuns((prev) =>
      prev.map((run) => ({
        ...run,
        goodCount: 0,
        mediumCount: 0,
        badCount: 0,
        votedCount: 0,
        netScore: 0,
      })),
    );
  };

  const handleInspectRun = async (runId: string) => {
    const run = await loadTestRunById(runId);
    if (!run) return;
    const safeRenders = Array.isArray(run.renders) ? run.renders : [];
    const firstSuccess = safeRenders.find(
      (r) => r.status === 'success' && r.imageDataUrl,
    );
    const label =
      IMAGE_MODELS.find((m) => m.id === run.model)?.label || run.model;
    setComparison({
      runId: run.id,
      renders: safeRenders,
      activeSlotIndex: firstSuccess?.index ?? 0,
      customerImage: run.customerImage || null,
      referenceImage: run.referenceImage || null,
      matchedAspectRatio: run.matchedAspectRatio || '1:1',
      modelLabel: label,
    });
  };

  const handleDeleteRun = async (runId: string) => {
    await deleteTestRun(runId);
    setRuns((prev) => prev.filter((r) => r.id !== runId));
    if (activeRunId === runId) {
      setActiveRunId(null);
    }
  };

  const handleClearAllRuns = async () => {
    await clearAllTestRuns();
    setRuns([]);
    setActiveRunId(null);
  };

  const handleResetWorkspace = () => {
    batchAbortRef.current?.abort();
    setIsRunning(false);
    setReferenceImage(null);
    setCustomerImage(null);
    setSystemPrompt('');
    setProductPrompt('');
    setSelectedSystemPresetId(null);
    setSelectedProductPresetId(null);
    setRenders(createIdleSlots());
    setActiveRunId(null);
    setBatchError(null);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917]">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        isRunning={isRunning}
        canRun={canRun}
        onRunBatch={() => void handleRunBatch()}
        onAbortBatch={handleAbortBatch}
      />

      {activeView === 'workbench' && (
        <main className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
          <WorkbenchSidebar
            model={model}
            onModelChange={setModel}
            apiProvider={apiProvider}
            onApiProviderChange={setApiProvider}
            vertexConfigured={vertexConfigured}
            imageSize={imageSize}
            onImageSizeChange={setImageSize}
            promptMode={promptMode}
            onPromptModeChange={setPromptMode}
            labelLocale={labelLocale}
            onLabelLocaleChange={setLabelLocale}
            allowFallback={allowFallback}
            onAllowFallbackChange={setAllowFallback}
            referenceImage={referenceImage}
            onReferenceImageChange={setReferenceImage}
            customerImage={customerImage}
            onCustomerImageChange={setCustomerImage}
            systemPrompt={systemPrompt}
            onSystemPromptChange={setSystemPrompt}
            productPrompt={productPrompt}
            onProductPromptChange={setProductPrompt}
            presets={presets}
            selectedSystemPresetId={selectedSystemPresetId}
            onSelectSystemPreset={handleSelectSystemPreset}
            selectedProductPresetId={selectedProductPresetId}
            onSelectProductPreset={handleSelectProductPreset}
            onSavePreset={handleSavePreset}
            onUpdatePreset={handleUpdatePreset}
            onResetWorkspace={handleResetWorkspace}
          />

          <VarianceGrid
            renders={renders}
            matchedAspectRatio={displayedRatio}
            modelLabel={displayedModelLabel}
            customerImage={
              hasAnyAttempt ? activeBatchCustomer : customerImage
            }
            referenceImage={
              hasAnyAttempt ? activeBatchReference : referenceImage
            }
            isRunning={isRunning}
            canRun={canRun}
            onRunBatch={() => void handleRunBatch()}
            onRetrySlot={(slotIdx) => void handleRetrySlot(slotIdx)}
            onOpenComparison={(slotIdx) =>
              setComparison({
                runId: activeRunId,
                renders,
                activeSlotIndex: slotIdx,
                customerImage: hasAnyAttempt
                  ? activeBatchCustomer
                  : customerImage,
                referenceImage: hasAnyAttempt
                  ? activeBatchReference
                  : referenceImage,
                matchedAspectRatio: displayedRatio,
                modelLabel: displayedModelLabel,
              })
            }
            onDownloadSlot={handleDownloadSlot}
            onDownloadAll={handleDownloadAll}
            onVoteSlot={(slotIdx, nextVote) =>
              handleVoteSlot(slotIdx, nextVote, activeRunId)
            }
            batchError={batchError}
          />
        </main>
      )}

      {activeView === 'scoreboard' && (
        <ScoreboardView
          runs={runs}
          presets={presets}
          onLoadCombination={handleLoadCombinationFromScoreboard}
          onResetAllScores={handleResetAllScores}
          onGoToWorkbench={() => setActiveView('workbench')}
        />
      )}

      {activeView === 'history' && (
        <RunHistoryView
          runs={runs}
          onLoadRunIntoWorkbench={(id) => void handleLoadRunIntoWorkbench(id)}
          onInspectRun={(id) => void handleInspectRun(id)}
          onDeleteRun={(id) => void handleDeleteRun(id)}
          onClearAllRuns={() => void handleClearAllRuns()}
        />
      )}

      {activeView === 'presets' && (
        <PresetsView
          presets={presets}
          onCreatePreset={handleSavePreset}
          onDeletePreset={handleDeletePreset}
          onApplyPresetToWorkbench={handleApplyPresetToWorkbench}
          onResetToCsvDefaults={() => void handleResetPresetsToCsv()}
        />
      )}

      <ComparisonSliderModal
        isOpen={Boolean(comparison)}
        onClose={() => setComparison(null)}
        renders={comparison?.renders || []}
        activeSlotIndex={comparison?.activeSlotIndex ?? 0}
        onSelectSlot={(index) =>
          setComparison((prev) =>
            prev ? {...prev, activeSlotIndex: index} : null,
          )
        }
        customerImage={comparison?.customerImage || null}
        referenceImage={comparison?.referenceImage || null}
        matchedAspectRatio={comparison?.matchedAspectRatio || '1:1'}
        modelLabel={comparison?.modelLabel || ''}
        onDownloadSlot={handleDownloadSlot}
        onVoteSlot={(slotIdx, nextVote) =>
          handleVoteSlot(slotIdx, nextVote, comparison?.runId ?? activeRunId)
        }
      />
    </div>
  );
}
