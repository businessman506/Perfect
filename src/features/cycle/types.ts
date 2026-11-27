import type { LocalDay } from '@/lib/dates';

/** Device-only data (privacy class 4). Nothing in this file's shapes may ever reach the network. */
export interface ManualPeriod {
  id: string;
  startDate: LocalDay;
  endDate?: LocalDay;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type FlowValue = 'unspecified' | 'light' | 'medium' | 'heavy' | 'none';

/** One Apple Health menstrual-flow sample, kept with its own UUID (tech spec 2.4). */
export interface HealthSample {
  uuid: string;
  startAt: string; // ISO instant
  endAt: string;
  flow: FlowValue;
  cycleStart: boolean;
  timeZone?: string;
  sourceBundleId?: string;
  importedAt: string;
}

export type TrackingMode = 'off' | 'manual' | 'apple_health';

export type SyncState =
  | 'not_connected'
  | 'importing'
  | 'connected'
  | 'no_records'
  | 'limited_history'
  | 'sync_failed'
  | 'device_unsupported'
  | 'unavailable';

export interface CycleSettings {
  enabled: boolean;
  mode: TrackingMode;
  /** Shown on Home only when the person also turned this on. */
  showOnHome: boolean;
  reminderEnabled: boolean;
  healthConnection: {
    requested: boolean;
    state: SyncState;
    lastSyncAt?: string;
    importedCount: number;
    historyMonths?: number;
  };
}

export const DEFAULT_CYCLE_SETTINGS: CycleSettings = {
  enabled: false,
  mode: 'off',
  showOnHome: false,
  reminderEnabled: false,
  healthConnection: { requested: false, state: 'not_connected', importedCount: 0 },
};

export interface CycleRepository {
  readonly kind: 'sqlcipher' | 'memory';
  getSettings(): Promise<CycleSettings>;
  saveSettings(s: CycleSettings): Promise<void>;
  listManual(): Promise<ManualPeriod[]>;
  upsertManual(p: ManualPeriod): Promise<void>;
  deleteManual(id: string): Promise<void>;
  listHealthSamples(): Promise<HealthSample[]>;
  replaceHealthSamples(samples: HealthSample[]): Promise<void>;
  deleteHealthSamples(): Promise<number>;
  /** Deletes every record and destroys the key. The original records in Apple Health are untouched. */
  wipe(): Promise<void>;
}
