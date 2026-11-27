/**
 * Encrypted on-device cycle vault (ADR-01, tech spec 2.4).
 *
 * - One SQLCipher file and one 256-bit Keychain/Keystore key per account id.
 * - Key accessibility: WHEN_UNLOCKED_THIS_DEVICE_ONLY, so it is never migrated to another device.
 * - secure_delete on; the file is excluded from iCloud/iTunes backup by the native module and
 *   from Android backup by android.allowBackup=false in app.json.
 * - Forward-only migrations tracked with PRAGMA user_version.
 *
 * This file must never import the backend, analytics or any network client (privacy test PV-02).
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { HealthKit } from './healthkit';
import { DEFAULT_CYCLE_SETTINGS, type CycleRepository, type CycleSettings, type HealthSample, type ManualPeriod } from './types';

export const VAULT_SCHEMA_VERSION = 1;

const MIGRATIONS: Record<number, string> = {
  1: `
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS manual_periods (
      id TEXT PRIMARY KEY NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS manual_periods_start ON manual_periods (start_date);
    CREATE TABLE IF NOT EXISTS health_samples (
      uuid TEXT PRIMARY KEY NOT NULL,
      start_at TEXT NOT NULL,
      end_at TEXT NOT NULL,
      flow TEXT NOT NULL,
      cycle_start INTEGER NOT NULL DEFAULT 0,
      time_zone TEXT,
      source_bundle_id TEXT,
      imported_at TEXT NOT NULL
    );
  `,
};

function fileName(accountId: string) {
  const safe = accountId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `cycle-vault-${safe}.db`;
}
function keyName(accountId: string) {
  return `perfect.cycle.key.${accountId.replace(/[^a-zA-Z0-9_.-]/g, '')}`;
}
const KEY_OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

async function getOrCreateKey(accountId: string): Promise<string> {
  const existing = await SecureStore.getItemAsync(keyName(accountId), KEY_OPTIONS);
  if (existing) return existing;
  const bytes = await Crypto.getRandomBytesAsync(32);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(keyName(accountId), hex, KEY_OPTIONS);
  return hex;
}

interface ManualRow {
  id: string;
  start_date: string;
  end_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
interface SampleRow {
  uuid: string;
  start_at: string;
  end_at: string;
  flow: string;
  cycle_start: number;
  time_zone: string | null;
  source_bundle_id: string | null;
  imported_at: string;
}

export class SqlCipherCycleRepository implements CycleRepository {
  readonly kind = 'sqlcipher' as const;
  private constructor(
    private db: SQLite.SQLiteDatabase,
    private accountId: string,
  ) {}

  static async open(accountId: string): Promise<SqlCipherCycleRepository> {
    const key = await getOrCreateKey(accountId);
    const db = await SQLite.openDatabaseAsync(fileName(accountId));
    // The key must be the first statement on a SQLCipher connection. The value is hex, so a raw key
    // literal is used and no user input is interpolated.
    await db.execAsync(`PRAGMA key = "x'${key}'";`);
    const check = await db.getFirstAsync<{ count: number }>('SELECT count(*) AS count FROM sqlite_master;');
    if (!check) throw new Error('Cycle vault could not be unlocked.');
    await db.execAsync('PRAGMA secure_delete = ON; PRAGMA foreign_keys = ON;');
    const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;'))?.user_version ?? 0;
    for (let v = version + 1; v <= VAULT_SCHEMA_VERSION; v++) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(MIGRATIONS[v]!);
        await db.execAsync(`PRAGMA user_version = ${v};`);
      });
    }
    const path = (db as unknown as { databasePath?: string }).databasePath;
    if (path) await HealthKit.excludeFromBackup(path);
    return new SqlCipherCycleRepository(db, accountId);
  }

  async getSettings(): Promise<CycleSettings> {
    const row = await this.db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', 'settings');
    if (!row) return DEFAULT_CYCLE_SETTINGS;
    return { ...DEFAULT_CYCLE_SETTINGS, ...(JSON.parse(row.value) as Partial<CycleSettings>) };
  }
  async saveSettings(s: CycleSettings): Promise<void> {
    await this.db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', 'settings', JSON.stringify(s));
  }
  async listManual(): Promise<ManualPeriod[]> {
    const rows = await this.db.getAllAsync<ManualRow>('SELECT * FROM manual_periods ORDER BY start_date');
    return rows.map((r) => ({
      id: r.id,
      startDate: r.start_date,
      endDate: r.end_date ?? undefined,
      notes: r.notes ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
  async upsertManual(p: ManualPeriod): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO manual_periods (id, start_date, end_date, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET start_date = excluded.start_date, end_date = excluded.end_date,
       notes = excluded.notes, updated_at = excluded.updated_at`,
      p.id,
      p.startDate,
      p.endDate ?? null,
      p.notes ?? null,
      p.createdAt,
      p.updatedAt,
    );
  }
  async deleteManual(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM manual_periods WHERE id = ?', id);
  }
  async listHealthSamples(): Promise<HealthSample[]> {
    const rows = await this.db.getAllAsync<SampleRow>('SELECT * FROM health_samples ORDER BY start_at');
    return rows.map((r) => ({
      uuid: r.uuid,
      startAt: r.start_at,
      endAt: r.end_at,
      flow: r.flow as HealthSample['flow'],
      cycleStart: r.cycle_start === 1,
      timeZone: r.time_zone ?? undefined,
      sourceBundleId: r.source_bundle_id ?? undefined,
      importedAt: r.imported_at,
    }));
  }
  async replaceHealthSamples(samples: HealthSample[]): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM health_samples');
      for (const s of samples) {
        await this.db.runAsync(
          'INSERT INTO health_samples (uuid, start_at, end_at, flow, cycle_start, time_zone, source_bundle_id, imported_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          s.uuid,
          s.startAt,
          s.endAt,
          s.flow,
          s.cycleStart ? 1 : 0,
          s.timeZone ?? null,
          s.sourceBundleId ?? null,
          s.importedAt,
        );
      }
    });
  }
  async deleteHealthSamples(): Promise<number> {
    const res = await this.db.runAsync('DELETE FROM health_samples');
    return res.changes;
  }
  async wipe(): Promise<void> {
    await this.db.closeAsync();
    await SQLite.deleteDatabaseAsync(fileName(this.accountId));
    await SecureStore.deleteItemAsync(keyName(this.accountId), KEY_OPTIONS);
  }
}

/** In-memory repository for tests and for platforms without SQLCipher (web preview). Never persisted. */
export class MemoryCycleRepository implements CycleRepository {
  readonly kind = 'memory' as const;
  private settings: CycleSettings = DEFAULT_CYCLE_SETTINGS;
  private manual = new Map<string, ManualPeriod>();
  private samples: HealthSample[] = [];
  async getSettings() {
    return this.settings;
  }
  async saveSettings(s: CycleSettings) {
    this.settings = s;
  }
  async listManual() {
    return [...this.manual.values()].sort((a, b) => a.startDate.localeCompare(b.startDate));
  }
  async upsertManual(p: ManualPeriod) {
    this.manual.set(p.id, p);
  }
  async deleteManual(id: string) {
    this.manual.delete(id);
  }
  async listHealthSamples() {
    return [...this.samples];
  }
  async replaceHealthSamples(samples: HealthSample[]) {
    this.samples = [...samples];
  }
  async deleteHealthSamples() {
    const n = this.samples.length;
    this.samples = [];
    return n;
  }
  async wipe() {
    this.settings = DEFAULT_CYCLE_SETTINGS;
    this.manual.clear();
    this.samples = [];
  }
}

/** Deletes a vault without opening it, used at account deletion and when the key is lost. */
export async function destroyVault(accountId: string): Promise<void> {
  try {
    await SQLite.deleteDatabaseAsync(fileName(accountId));
  } catch {
    // The file may not exist; nothing to delete.
  }
  await SecureStore.deleteItemAsync(keyName(accountId), KEY_OPTIONS);
}
