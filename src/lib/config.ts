/**
 * Runtime configuration. Only EXPO_PUBLIC_ variables are readable in the app, and none of them
 * may hold a secret: the Supabase anon key is public by design and protected by row-level security.
 * LLM keys and the service-role key live only in Supabase function secrets (tech spec 1.5, 8.3).
 */
export type AppEnv = 'development' | 'staging' | 'production';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const env = (process.env.EXPO_PUBLIC_APP_ENV ?? 'development') as AppEnv;

export const config = {
  env,
  supabaseUrl: url,
  supabaseAnonKey: anonKey,
  inviteBaseUrl: process.env.EXPO_PUBLIC_INVITE_BASE_URL ?? 'https://perfect.example/invite',
  /**
   * Without Supabase settings the app runs in local preview mode: one device, no server, and every
   * screen that depends on the server says so. Preview mode is refused in production builds.
   */
  isPreviewMode: !url || !anonKey,
} as const;

if (config.env === 'production' && config.isPreviewMode) {
  throw new Error('Production builds need EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
}
