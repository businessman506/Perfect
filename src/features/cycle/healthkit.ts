/**
 * JavaScript side of the native PerfectHealthKit module (modules/perfect-healthkit).
 *
 * Real HealthKit only. When the native module is missing (Android, web, Expo Go, a build without the
 * module) every call reports "unsupported"; nothing is simulated and no record is fabricated.
 * Read-only: the module never writes to Apple Health.
 */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { FlowValue, HealthSample } from './types';

interface NativeSample {
  uuid: string;
  startAt: string;
  endAt: string;
  /** HKCategoryValueVaginalBleeding raw value. */
  value: number;
  cycleStart: boolean;
  timeZone?: string | null;
  sourceBundleId?: string | null;
}

interface NativeModuleShape {
  isAvailable(): boolean;
  requestReadAuthorization(): Promise<boolean>;
  queryMenstrualFlow(startISO: string | null): Promise<NativeSample[]>;
  excludeFromBackup(path: string): Promise<boolean>;
}

const native = Platform.OS === 'ios' ? requireOptionalNativeModule<NativeModuleShape>('PerfectHealthKit') : null;

/** HKCategoryValueVaginalBleeding: 1 unspecified, 2 light, 3 medium, 4 heavy, 5 none. */
export function flowFromRaw(value: number): FlowValue {
  switch (value) {
    case 1:
      return 'unspecified';
    case 2:
      return 'light';
    case 3:
      return 'medium';
    case 4:
      return 'heavy';
    default:
      return 'none';
  }
}

export type AuthorizationOutcome = 'prompt_completed' | 'unsupported' | 'error';

export const HealthKit = {
  /** True only on an iPhone build that contains the native module and where Health data exists. */
  isSupported(): boolean {
    try {
      return !!native && native.isAvailable();
    } catch {
      return false;
    }
  },

  /**
   * Shows the system Health sheet for menstrual flow (read only). HealthKit never reveals whether
   * read access was granted, so success only means the prompt finished (spec 7.2).
   */
  async requestAuthorization(): Promise<AuthorizationOutcome> {
    if (!native || !this.isSupported()) return 'unsupported';
    try {
      await native.requestReadAuthorization();
      return 'prompt_completed';
    } catch {
      return 'error';
    }
  },

  async readMenstrualFlow(since?: Date): Promise<HealthSample[]> {
    if (!native) throw new Error('HealthKit is not available on this device.');
    const importedAt = new Date().toISOString();
    const rows = await native.queryMenstrualFlow(since ? since.toISOString() : null);
    return rows.map((r) => ({
      uuid: r.uuid,
      startAt: r.startAt,
      endAt: r.endAt,
      flow: flowFromRaw(r.value),
      cycleStart: r.cycleStart,
      timeZone: r.timeZone ?? undefined,
      sourceBundleId: r.sourceBundleId ?? undefined,
      importedAt,
    }));
  },

  async excludeFromBackup(path: string): Promise<void> {
    if (!native) return;
    try {
      await native.excludeFromBackup(path.replace(/^file:\/\//, ''));
    } catch {
      // Reported in Settings as "backup exclusion not confirmed" in a later pass (spec 4.5).
    }
  },
};
