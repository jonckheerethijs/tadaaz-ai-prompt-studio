import type {
  ApiProvider,
  GeminiImageModelId,
  ImageResolution,
  LabelLocale,
  PromptMode,
  PromptPreset,
  RenderVote,
  TestRun,
  TestRunSummary,
} from '../types.ts';
import {computeVoteStats} from './scoring.ts';

const PRESETS_KEY = 'pvs_prompt_presets_v3';
const DRAFT_KEY = 'pvs_workbench_draft_v3';

const DB_NAME = 'prompt_variance_studio_db';
const DB_VERSION = 1;
const RUNS_STORE = 'test_runs';

export interface WorkbenchDraft {
  model: GeminiImageModelId;
  apiProvider: ApiProvider;
  imageSize: ImageResolution;
  promptMode: PromptMode;
  labelLocale: LabelLocale;
  allowFallback: boolean;
  systemPrompt: string;
  productPrompt: string;
  selectedSystemPresetId: string | null;
  selectedProductPresetId: string | null;
}

export function hasSavedPresets(): boolean {
  try {
    return localStorage.getItem(PRESETS_KEY) !== null;
  } catch {
    return false;
  }
}

export function hasSavedDraft(): boolean {
  try {
    return localStorage.getItem(DRAFT_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadPresets(): PromptPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (raw === null) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePresets(presets: PromptPreset[]): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore localStorage quota issues for small preset lists
  }
}

export function loadDraft(): WorkbenchDraft {
  const defaults: WorkbenchDraft = {
    model: 'gemini-3.1-flash-lite-image',
    apiProvider: 'gemini_api',
    imageSize: '1K',
    promptMode: 'combined',
    labelLocale: 'nl',
    allowFallback: false,
    systemPrompt: '',
    productPrompt: '',
    selectedSystemPresetId: null,
    selectedProductPresetId: null,
  };

  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<WorkbenchDraft>;
    return {
      model: parsed.model || defaults.model,
      apiProvider: parsed.apiProvider || defaults.apiProvider,
      imageSize: parsed.imageSize || defaults.imageSize,
      promptMode: parsed.promptMode || defaults.promptMode,
      labelLocale: parsed.labelLocale || defaults.labelLocale,
      allowFallback: Boolean(parsed.allowFallback),
      systemPrompt:
        typeof parsed.systemPrompt === 'string'
          ? parsed.systemPrompt
          : defaults.systemPrompt,
      productPrompt:
        typeof parsed.productPrompt === 'string'
          ? parsed.productPrompt
          : defaults.productPrompt,
      selectedSystemPresetId: parsed.selectedSystemPresetId ?? null,
      selectedProductPresetId: parsed.selectedProductPresetId ?? null,
    };
  } catch {
    return defaults;
  }
}

export function saveDraft(draft: WorkbenchDraft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage errors
  }
}

function openRunsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(RUNS_STORE)) {
        const store = db.createObjectStore(RUNS_STORE, {keyPath: 'id'});
        store.createIndex('createdAt', 'createdAt', {unique: false});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

export async function loadTestRunSummaries(): Promise<TestRunSummary[]> {
  try {
    const db = await openRunsDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(RUNS_STORE, 'readonly');
      const store = tx.objectStore(RUNS_STORE);
      const summaries: TestRunSummary[] = [];
      const req = store.openCursor();

      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          summaries.sort((a, b) => b.createdAt - a.createdAt);
          resolve(summaries);
          return;
        }
        const run = cursor.value as Partial<TestRun>;
        const renders = Array.isArray(run.renders) ? run.renders : [];
        const successCount = renders.filter(
          (r) => r?.status === 'success' && Boolean(r?.imageDataUrl),
        ).length;
        const voteStats = computeVoteStats(renders);
        const totalCost = renders.reduce(
          (acc, r) => acc + (r?.estimatedCost ?? 0),
          0,
        );

        summaries.push({
          id: String(run.id || cursor.key),
          createdAt: Number(run.createdAt || 0),
          model: run.model || 'gemini-3.1-flash-lite-image',
          apiProvider: run.apiProvider || 'gemini_api',
          matchedAspectRatio: run.matchedAspectRatio || '1:1',
          systemPrompt: String(run.systemPrompt || ''),
          productPrompt: String(run.productPrompt || ''),
          systemPresetName: run.systemPresetName ?? null,
          productPresetName: run.productPresetName ?? null,
          successCount,
          ...voteStats,
          totalCost,
          referenceThumbUrl:
            run.referenceImage?.thumbDataUrl ||
            run.referenceImage?.dataUrl ||
            null,
          customerThumbUrl:
            run.customerImage?.thumbDataUrl ||
            run.customerImage?.dataUrl ||
            null,
          renderThumbUrls: renders.map(
            (r) => r?.thumbDataUrl || r?.imageDataUrl || null,
          ),
        });
        cursor.continue();
      };

      req.onerror = () =>
        reject(req.error || new Error('Failed to read test run summaries.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function loadTestRunById(runId: string): Promise<TestRun | null> {
  try {
    const db = await openRunsDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(RUNS_STORE, 'readonly');
      const store = tx.objectStore(RUNS_STORE);
      const req = store.get(runId);
      req.onsuccess = () => resolve((req.result as TestRun) || null);
      req.onerror = () =>
        reject(req.error || new Error('Failed to read test run.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveTestRun(run: TestRun): Promise<void> {
  const db = await openRunsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    const store = tx.objectStore(RUNS_STORE);
    store.put(run);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to save test run.'));
    };
  });
}

export async function deleteTestRun(runId: string): Promise<void> {
  const db = await openRunsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    const store = tx.objectStore(RUNS_STORE);
    store.delete(runId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to delete test run.'));
    };
  });
}

export async function clearAllTestRuns(): Promise<void> {
  const db = await openRunsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    const store = tx.objectStore(RUNS_STORE);
    store.clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to clear test runs.'));
    };
  });
}

export async function updateRunSlotVote(
  runId: string,
  slotIndex: number,
  vote: RenderVote | null,
): Promise<TestRun | null> {
  const db = await openRunsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    const store = tx.objectStore(RUNS_STORE);
    const getReq = store.get(runId);
    let updatedRun: TestRun | null = null;

    getReq.onsuccess = () => {
      const existing = getReq.result as TestRun | undefined;
      if (!existing || !Array.isArray(existing.renders)) {
        return;
      }
      updatedRun = {
        ...existing,
        renders: existing.renders.map((slot) =>
          slot.index === slotIndex ? {...slot, vote} : slot,
        ),
      };
      store.put(updatedRun);
    };

    tx.oncomplete = () => {
      db.close();
      resolve(updatedRun);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to update render vote.'));
    };
  });
}

export async function resetAllRunVotes(): Promise<void> {
  const db = await openRunsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    const store = tx.objectStore(RUNS_STORE);
    const req = store.openCursor();

    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const existing = cursor.value as TestRun;
      if (Array.isArray(existing?.renders)) {
        const cleaned: TestRun = {
          ...existing,
          renders: existing.renders.map((slot) => ({...slot, vote: null})),
        };
        cursor.update(cleaned);
      }
      cursor.continue();
    };

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to reset all scores.'));
    };
  });
}
