import { config } from '@/lib/config';
import { PreviewBackend } from './previewBackend';
import type { Backend } from './types';

let instance: Backend | undefined;

/** The single backend for the app. Supabase when configured, otherwise the labelled local preview. */
export function backend(): Backend {
  if (!instance) {
    if (config.isPreviewMode) {
      instance = new PreviewBackend();
    } else {
      // Loaded lazily so preview builds and tests never construct a Supabase client.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { SupabaseBackend } = require('./supabaseBackend') as typeof import('./supabaseBackend');
      instance = new SupabaseBackend();
    }
  }
  return instance;
}

/** Test seam. */
export function setBackendForTests(b: Backend | undefined) {
  instance = b;
}

export * from './types';
