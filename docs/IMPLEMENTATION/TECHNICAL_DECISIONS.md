# Technical decisions

Each entry gives the decision, why it was made, and what would make us revisit it.

## TD-01 Expo SDK 58 with development builds, not Expo Go
SQLCipher, HealthKit and local authentication are native code that Expo Go doesn't include, so the app needs a development build (`npx expo run:ios` or `eas build --profile development`). Native projects are generated from `app.json` (Continuous Native Generation). The `ios/` and `android/` folders aren't committed.

## TD-02 Expo Router with native tabs and protected stacks
- `expo-router/unstable-native-tabs` gives the system tab bar on each platform: the floating iOS bar that minimises on scroll, and the Material bar on Android.
- `Stack.Protected` guards separate auth, onboarding and the app, so routes can't be reached in the wrong state.
- There are exactly five tabs. Cycle lives under My Couple → Me, not as a sixth tab.
- Revisit if the native tabs API changes when it leaves "unstable".

## TD-03 Preview mode when no Supabase project is configured
With no `EXPO_PUBLIC_SUPABASE_*` values, the app uses a local `PreviewBackend` (AsyncStorage, salted SHA-256 passwords) so every screen can be used and tested.
- A banner says "Preview" on every screen.
- Invitations and the Coach throw `not_configured` rather than faking a partner or AI replies.
- `config.ts` refuses preview mode when `EXPO_PUBLIC_APP_ENV=production`.

## TD-04 Couple logic in Postgres RPCs, not Edge Functions
Create couple, invite, accept, decline, revoke and unlink are `security definer` functions with `search_path = ''`.
- They run in one transaction with row locks, and the database tests exercise them directly.
- Errors use the format `code: detail`, which the client maps to user-facing messages.

## TD-05 Invitation tokens
- The token is a random UUID returned once. Only its SHA-256 hash is stored.
- Links expire after 7 days and work once. There is a limit of 5 per inviter per day.
- Accepting requires a signed-in account, and neither person may already be linked.

## TD-06 Data separation
- **Class 1, private:** profile and relationship preferences.
  - Preferences are shared only when `share_with_partner` is on (off by default).
  - Private events are visible to their owner only.
- **Class 2, couple-shared:** shared events, goals and activities. Visible to active members only, so unlinking revokes access at once.
- **Class 3, device-only:** cycle records and growth reflections. These never reach the server.
- **Server-only:** audit log and AI usage counts (no text).

## TD-07 Cycle data stays on the device
- The SQLCipher database key is 32 random bytes in the Secure Store (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). The database file is excluded from iCloud backup, and Android `allowBackup` is false.
- A static test (`privacy.test.ts`) fails if cycle code imports the backend, Supabase, analytics, notifications or Coach code, or uses fetch, XHR, WebSocket or console logging.
- A second test fails if the Coach screen or gateway reference cycle code.

## TD-08 Cycle estimation rules
- Uses the median of the latest 3–6 complete intervals. Intervals outside 15–60 days are ignored.
- Confidence is "higher" only with at least 4 intervals and a variation of 4 days or less.
- The estimate goes stale after 1.5× the median cycle length since the last start.
- Phases are menstrual, follicular, ovulatory and luteal. Ovulation is placed 14 ± 2 days before the next expected period (a standard luteal-length assumption).
- Every estimate is labelled "Estimated", with copy saying it isn't for contraception or diagnosis.
- Manual records win over Apple Health records for overlapping periods.

## TD-09 Growth reflections stay on the device
Written answers in reflections and builders are stored locally (zustand persist, AsyncStorage) and cleared when the account is deleted. Only completion (`content_id`, state, time) syncs. This keeps sensitive personal writing off the server without needing extra encryption design for this pass.

**Revisit:** move reflections into the encrypted vault if they need protecting at rest beyond OS sandboxing.

## TD-10 AI gateway: server-side, provider-agnostic, no retention
- **Where it runs:** a Supabase Edge Function. The app sends the user's JWT; the function verifies it and holds `ANTHROPIC_API_KEY` as a secret.
- **Provider:** a provider interface, with an Anthropic implementation using `claude-haiku-5-5`, low effort and a JSON-schema output format, and a cached system prompt. A mock provider exists for CI and is refused in production.
- **Before the model call:**
  - closed input schema
  - quota (30 per hour, 200 per day)
  - regex safety screen that returns resources instead of calling the model
  - redaction of emails, phone numbers and links
- **After the model call:** one retry on malformed output, then an output safety screen.
- **Retention:** no conversation table exists. Usage rows hold counts and status only. `metadata.user_id` is a salted hash.

## TD-11 Safety layer is a placeholder
The regex screen covers self-harm, violence or abuse, coercive control, minors and medical emergencies. It is deliberately conservative but not production-grade. A safety reviewer must sign off on the categories, copy and regional resources before launch (OPEN_QUESTIONS Q6).

## TD-12 Coach output languages
The Coach can reply in English, Spanish, French, German, Portuguese and Italian. The app interface is English only in this pass.

## TD-13 Calendar time model
- All-day events store a local date.
- Timed events store UTC instants plus the IANA zone they were created in. Repeats keep wall-clock time in that zone across DST changes, and the agenda groups occurrences by the viewer's zone.
- Edits use an optimistic `version` check.

## TD-14 Notifications are local
- `planNotifications` is a pure function: generic text, quiet hours, frequency, and a cap of 60 because iOS keeps 64 pending.
- The service replaces only notifications it tagged, so other reminders survive.
- Push notifications between partners need a push service and device-token registration. The `core.devices` table exists, but push is out of scope here.

## TD-15 Supabase schemas exposed to the API
`public, core, calendar, growth, coach` are exposed (see `supabase/config.toml`). `app` (helpers, audit, jobs) is never exposed. Hosted projects need the same list set in the dashboard.

## TD-16 Simple data loading over a query library
`useQuery` with key-based invalidation covers the app's needs (a handful of lists per screen) without adding TanStack Query.

**Revisit:** if offline caching or pagination becomes necessary.

## TD-17 Out of scope for this pass
"My Health" and "Orbit" from the technical spec, partner push notifications, in-app purchases, analytics, and localisation of the interface. `shared_activities` lives in `core` rather than a separate `orbit` schema.
