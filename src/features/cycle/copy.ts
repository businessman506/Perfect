import type { SyncState } from './types';

/** Apple Health sync state copy (spec CY-06). An empty read is never described as a denial. */
export const SYNC_COPY: Record<SyncState, string> = {
  not_connected: 'Not connected.',
  importing: 'Reading from Apple Health…',
  connected: 'Connected. Records from Apple Health appear alongside yours.',
  no_records: 'No menstrual records were found. If you expected some, check access in the Health app under Sharing > Apps > PERFECT.',
  limited_history: 'Only a few months of records were found, so estimates may be less certain.',
  sync_failed: "Apple Health couldn't be read just now. Your records here are unchanged. Try again later.",
  device_unsupported: "Apple Health isn't available on this device. Manual logging works fully.",
  unavailable: "Apple Health couldn't be reached. Manual logging works fully.",
};
