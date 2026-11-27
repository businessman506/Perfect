# PERFECT

**Better communication. Deeper connection.** A relationship companion app for iOS and Android, built with Expo (SDK 58), React Native, TypeScript and Supabase.

The app has five sections: Home, My Couple (with private cycle tracking under "Me"), Conversation Coach, Calendar and Relationship Growth.

## Start here

```bash
npm install
cp .env.example .env     # leave the Supabase values empty to run in local preview mode
npx expo run:ios         # or: npx expo run:android  (a development build; Expo Go is not enough)
```

Preview mode keeps everything on the device and labels every screen "Preview". Partner invitations and the Coach need a real Supabase project, so in preview mode they explain why they're unavailable instead of faking a result.

## Checks

```bash
npm run check            # typecheck (app and Edge Functions), lint, unit tests
npm run test:db          # RLS and couple-lifecycle tests against local Postgres 16 (see supabase/tests/README.md)
```

## Layout

| Path | What it is |
| --- | --- |
| `src/app/` | Routes (Expo Router). `(auth)`, `onboarding`, `(tabs)/{home,couple,coach,calendar,growth}`, `settings`, `invite/[token]` |
| `src/components/` | Shared UI primitives, date and time fields, month grid, lock overlay |
| `src/features/` | Feature logic: `cycle` (engine, encrypted vault, HealthKit), `calendar`, `notifications`, `growth`, `couple`, `home` |
| `src/services/` | The `Backend` interface with Supabase and preview implementations |
| `modules/perfect-healthkit/` | Local Expo module (Swift): read-only Apple Health menstrual flow |
| `supabase/migrations/` | Schema, RLS and RPCs |
| `supabase/functions/ai-gateway/` | Coach AI gateway (Edge Function). The only place an AI key exists |
| `docs/IMPLEMENTATION/` | Audit, status, decisions and open questions |

## Privacy in one paragraph

Cycle records and growth reflections never leave the phone. Cycle data is stored in an SQLCipher database whose key is in the Secure Store, and the file is excluded from backups. Automated tests fail the build if cycle code could reach the network, the backend, analytics or the Coach. Relationship preferences are private unless the person turns sharing on. Disconnecting a partner revokes access to shared data immediately.

## Secrets

Only `EXPO_PUBLIC_SUPABASE_URL` and the anon key go in the app. The Supabase service-role key and `ANTHROPIC_API_KEY` belong in Supabase function secrets, never in `.env` or the client.

See [docs/IMPLEMENTATION/DEVELOPMENT_STATUS.md](docs/IMPLEMENTATION/DEVELOPMENT_STATUS.md) for what is built, what is tested, and what still needs a device or live services.
