/**
 * Cycle state for the screens. Reads and writes only the on-device vault and HealthKit.
 * Must never import the backend or Coach modules (privacy scan in __tests__/privacy.test.ts).
 */
import { Platform } from 'react-native';
import { create } from 'zustand';
import { newId } from '@/lib/id';
import { today, type LocalDay } from '@/lib/dates';
import { estimateCycle, mergePeriods, type CycleEstimate, type Period } from './engine';
import { derivePeriodsFromSamples, historyMonths, LIMITED_HISTORY_MONTHS } from './healthSync';
import { HealthKit } from './healthkit';
import { validatePeriodInput, type PeriodInput } from './validation';
import { DEFAULT_CYCLE_SETTINGS, type CycleRepository, type CycleSettings, type HealthSample, type ManualPeriod } from './types';
import { MemoryCycleRepository, SqlCipherCycleRepository, destroyVault } from './vault';

interface CycleState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  accountId?: string;
  repo?: CycleRepository;
  settings: CycleSettings;
  manual: ManualPeriod[];
  samples: HealthSample[];
  periods: Period[];
  estimate: CycleEstimate;
  error?: string;
  open(accountId: string): Promise<void>;
  close(): void;
  updateSettings(patch: Partial<CycleSettings>): Promise<void>;
  savePeriod(input: PeriodInput, editingId?: string): Promise<{ ok: true } | { ok: false; field: string; message: string }>;
  deletePeriod(id: string): Promise<void>;
  syncHealth(): Promise<void>;
  connectHealth(): Promise<void>;
  disconnectHealth(deleteImported: boolean): Promise<number>;
  deleteAll(): Promise<number>;
  recompute(day?: LocalDay): void;
}

function manualToPeriod(m: ManualPeriod): Period {
  return { id: m.id, startDate: m.startDate, endDate: m.endDate, source: 'manual' };
}

async function openRepo(accountId: string): Promise<CycleRepository> {
  if (Platform.OS === 'web') return new MemoryCycleRepository();
  return SqlCipherCycleRepository.open(accountId);
}

export const useCycle = create<CycleState>()((set, get) => ({
  status: 'idle',
  settings: DEFAULT_CYCLE_SETTINGS,
  manual: [],
  samples: [],
  periods: [],
  estimate: { status: 'empty' },

  async open(accountId) {
    if (get().accountId === accountId && get().status === 'ready') return;
    set({ status: 'loading', accountId, error: undefined });
    try {
      const repo = await openRepo(accountId);
      const [settings, manual, samples] = await Promise.all([repo.getSettings(), repo.listManual(), repo.listHealthSamples()]);
      set({ repo, settings, manual, samples, status: 'ready' });
      get().recompute();
    } catch {
      set({ status: 'error', error: "Your cycle records couldn't be opened on this device. They haven't been changed." });
    }
  },

  close() {
    set({ status: 'idle', accountId: undefined, repo: undefined, manual: [], samples: [], periods: [], estimate: { status: 'empty' }, settings: DEFAULT_CYCLE_SETTINGS });
  },

  recompute(day) {
    const { manual, samples } = get();
    const imported = derivePeriodsFromSamples(samples);
    const periods = mergePeriods(manual.map(manualToPeriod), imported);
    set({ periods, estimate: estimateCycle(periods, day ?? today()) });
  },

  async updateSettings(patch) {
    const repo = get().repo;
    if (!repo) return;
    const settings = { ...get().settings, ...patch };
    await repo.saveSettings(settings);
    set({ settings });
  },

  async savePeriod(input, editingId) {
    const { repo, periods, manual } = get();
    if (!repo) return { ok: false, field: 'startDate', message: 'Cycle tracking is not open.' };
    const result = validatePeriodInput(input, periods, today(), editingId);
    if (!result.ok) return result;
    const now = new Date().toISOString();
    const prev = editingId ? manual.find((m) => m.id === editingId) : undefined;
    const record: ManualPeriod = {
      id: prev?.id ?? newId(),
      startDate: input.startDate!,
      endDate: input.endDate ?? undefined,
      notes: input.notes?.trim() || undefined,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };
    await repo.upsertManual(record);
    set({ manual: await repo.listManual() });
    get().recompute();
    return { ok: true };
  },

  async deletePeriod(id) {
    const repo = get().repo;
    if (!repo) return;
    await repo.deleteManual(id);
    set({ manual: await repo.listManual() });
    get().recompute();
  },

  async connectHealth() {
    if (!HealthKit.isSupported()) {
      await get().updateSettings({ healthConnection: { ...get().settings.healthConnection, state: 'device_unsupported' } });
      return;
    }
    const outcome = await HealthKit.requestAuthorization();
    if (outcome !== 'prompt_completed') {
      await get().updateSettings({ healthConnection: { ...get().settings.healthConnection, state: outcome === 'unsupported' ? 'device_unsupported' : 'unavailable' } });
      return;
    }
    await get().updateSettings({ mode: 'apple_health', healthConnection: { ...get().settings.healthConnection, requested: true } });
    await get().syncHealth();
  },

  async syncHealth() {
    const { repo, settings } = get();
    if (!repo) return;
    if (!HealthKit.isSupported()) {
      await get().updateSettings({ healthConnection: { ...settings.healthConnection, state: 'device_unsupported' } });
      return;
    }
    await get().updateSettings({ healthConnection: { ...settings.healthConnection, state: 'importing' } });
    try {
      const samples = await HealthKit.readMenstrualFlow();
      await repo.replaceHealthSamples(samples);
      set({ samples });
      get().recompute();
      const imported = derivePeriodsFromSamples(samples);
      const months = historyMonths(imported, today());
      // An empty result is never treated as a denial (spec CY-06).
      const state = samples.length === 0 ? 'no_records' : months < LIMITED_HISTORY_MONTHS ? 'limited_history' : 'connected';
      await get().updateSettings({
        healthConnection: { requested: true, state, lastSyncAt: new Date().toISOString(), importedCount: samples.length, historyMonths: months },
      });
    } catch {
      await get().updateSettings({ healthConnection: { ...get().settings.healthConnection, state: 'sync_failed' } });
    }
  },

  async disconnectHealth(deleteImported) {
    const repo = get().repo;
    if (!repo) return 0;
    let removed = 0;
    if (deleteImported) {
      removed = await repo.deleteHealthSamples();
      set({ samples: [] });
      get().recompute();
    }
    await get().updateSettings({ mode: 'manual', healthConnection: { ...DEFAULT_CYCLE_SETTINGS.healthConnection } });
    return removed;
  },

  async deleteAll() {
    const { repo, accountId, manual, samples } = get();
    const count = manual.length + samples.length;
    if (repo) await repo.wipe();
    else if (accountId) await destroyVault(accountId);
    get().close();
    if (accountId) await get().open(accountId);
    return count;
  },
}));
