# Development status

Last updated: 27 November 2026 · Branch: `feat/mvp-foundation`

Status key:

- **Built and tested:** code exists and automated tests cover it here.
- **Built, unverified:** code exists but couldn't be run in this environment (needs a device, a live service or keys).
- **Partial:** some of the scope is missing.
- **Not started.**

## Checks (latest run)

| Check | Command | Result |
| --- | --- | --- |
| Typecheck (app and Edge Functions) | `npm run typecheck` | Pass, 0 errors |
| Lint | `npm run lint` | Pass, 0 problems |
| Unit tests | `npm test` | 75 passed, 7 suites |
| Database and security tests (Postgres 16) | `npm run test:db` | 26 passed |
| JS bundle, iOS | `npx expo export --platform ios` | Bundles, 1510 modules |
| JS bundle, Android | `npx expo export --platform android` | Bundles, 1522 modules |
| Native build (EAS or Xcode) | — | Not run: no macOS or signing here |
| End-to-end (Maestro or Detox) | — | Not started |

## Modules

### Foundation

**Status:** Built and tested.

- Strict TypeScript, path alias `@/`, env config with a production guard (preview mode is refused in production).
- Error model (`AppError`, user-facing messages) and a global error boundary with a recovery screen.
- Theme from the brand palette (#FFF8F0, #F47721, #202124, #F1E7DC, #FFFFFF):
  - light and dark palettes
  - type scale, spacing, radius, 44/48 pt touch targets, motion tokens
  - appearance can be set to System, Light or Dark
- Shared primitives: text, buttons, cards, list rows, toggles, text fields with announced errors, chips, segmented control, notices, empty, loading and error states, visibility indicators, date and time pickers, month grid.
- Navigation is a native tab bar with exactly five tabs (Home, My Couple, Coach, Calendar, Growth). Auth, onboarding and the main app are separated by protected stacks. Settings opens as a modal. Cycle sits inside My Couple.
- App lock overlay: covers content in the app switcher, and with lock on it asks for Face ID, Touch ID or the passcode after 60 seconds in the background. Built, unverified on a device.

### Auth and onboarding

**Status:** Built and tested (preview backend). Unverified against live Supabase.

- Welcome, sign up (name, email, password of 10+ characters, 18+ confirmation, terms), sign in, password reset request, email-confirmation state.
- Onboarding: profile (name, pronouns, birthday), then "set up our couple space" or "start on my own".

### 01 Home

**Status:** Built.

- Greeting by time of day and name, plus the date.
- Today stack of at most four cards:
  - relationship duration, or a prompt to set up or invite
  - up to two upcoming shared or important dates
  - today's practice
- Quick access to the Coach and to adding a date.
- Optional cycle summary, shown only when cycle tracking and "show on Home" are both on. It is labelled "On this device only".
- Every card comes from real state. There is no demo data.

### 02 My Couple

**Status:** Built. Database rules tested; screens unverified against a live project.

- "Us" segment:
  - relationship name, together-since date and anniversary
  - invite link (7-day expiry, single use, 5 per day, revocable), shared through the share sheet
  - partner card
  - partner's preferences, only if the partner chose to share them
  - shared goals and shared activities (add, complete, delete)
  - disconnect, with a confirmation
- "Me" segment: relationship preferences (stage, focus areas, love languages, communication, conflict, check-ins) with **sharing off by default**, plus the entry to Cycle.
- Invitation acceptance screen (`perfect://invite/<token>`). It requires sign-in and explains what is and isn't shared, then offers Accept or Decline.
- Works with one registered person.
- Database tests cover:
  - unlink revokes access immediately
  - a partner can't read private rows
  - invitation abuse: reuse, expiry, self-accept, rate limit, already linked
- In preview mode, invitations show an honest "needs a live server" notice.

### 03 Cycle tracking and Apple Health

**Status:**

- Manual tracking: built and tested.
- Encrypted vault: built and unit-tested with an in-memory repository. SQLCipher on device is unverified.
- HealthKit: built, never compiled.

Details:

- Setup (CY-01): optional, explains the privacy model, starts manual tracking, and can add Apple Health.
- Overview (CY-02):
  - cycle day, estimated phase and the next-period range
  - the confidence level and how many cycles it is based on
  - insufficient, stale and empty states, with disclaimer copy
- Calendar (CY-03): recorded days filled, estimates dashed, a legend, and day details with log or edit.
- Log and edit (CY-04): validation copy from the spec, notes, delete.
- History: newest first, with cycle and period lengths and their source.
- Settings (CY-06 to CY-08):
  - Apple Health connect, read again, disconnect (keep or remove imported copies) and open Settings
  - Home summary toggle
  - turn off tracking
  - delete all cycle data, with counts
- Privacy guarantees:
  - cycle data lives only in the on-device vault (SQLCipher key in the Secure Store, excluded from backup)
  - a static test fails the build if cycle code imports the backend, Supabase, analytics, notifications or Coach code, or calls fetch or logs
  - a second test checks that the Coach screen and AI gateway never reference cycle code
  - no database table can hold cycle vocabulary (PV-01 test)
- HealthKit module (`modules/perfect-healthkit`): read-only menstrual flow. An empty read is never treated as a denial. **Needs a device build to verify.**
- Cycle reminders are not built. The planner deliberately excludes them, and they need their own on-device scheduler.

### 04 Conversation Coach

**Status:** Built. Gateway logic is tested with a provider stub. The live model call is unverified (no key here).

- App:
  - text input (1,000 characters), 8 contexts, 6 reply languages
  - five styles (Teasing, Flirty, Playful challenge, Cheeky, Smooth), or one chosen style
  - Copy (with haptic feedback), Regenerate, Shorter and More natural on each reply
  - "Generated by AI" label, safety notice with resources, loading and error states, preview-mode notice
- Server (`supabase/functions/ai-gateway`):
  - JWT required, closed request schema, kill switch
  - per-user quota (30 per hour, 200 per day)
  - input safety screen and redaction of emails, phones and URLs
  - structured JSON output, one retry, output screen
  - usage logged without message text
  - no conversation storage (`stored: false`); a mock provider is refused in production
- The app holds no AI key. Cycle data can't reach this path (privacy tests).
- Model: `claude-haiku-5-5` with low effort and JSON-schema output.

### 05 Calendar

**Status:** Built and tested (recurrence, time zones, validation).

- Month grid with event dots, day list, and an "Upcoming" agenda for the next 60 days.
- Editor:
  - name and type (event, anniversary, birthday, milestone, date night)
  - all-day or timed (start and end); dates and times in the device zone
  - repeat (none, daily, weekly, monthly, yearly; anniversaries and birthdays default to yearly)
  - private or shared (shared only when connected)
  - reminders (at the time, 30 minutes, 2 hours, 1 day or 1 week before), notes, delete
- Optimistic concurrency: a stale edit is rejected with a conflict message.
- Partner-created shared events are read-only for the other partner.
- Tests cover:
  - weekly series ending on a date
  - monthly repeats
  - 29 February anniversaries in common years
  - DST-safe timed repeats (Europe/London)
- Known gap: a partner can't set personal reminders on a shared event they didn't create, because reminders are saved with the event. The schema already has per-user `event_reminders`; the UI needs a reminders-only save path.

### 06 Relationship Growth

**Status:** Built.

- Ten topics: emotional intelligence, active listening, attachment, nonviolent communication, conflict resolution, empathy, boundaries, trust, appreciation, emotional intimacy.
- Each topic has key ideas and two interactive exercises.
- Four exercise types:
  - scenarios with feedback on each choice
  - guided steps you check off
  - private reflections
  - sentence builders (such as the nonviolent-communication request)
- Completion syncs to the account with no text. Written answers stay on the device (TD-09).
- Daily practice rotates by date. There is a support resources screen.
- Content is **draft copy** and needs review by a content or clinical adviser (Q8).

### 07 Notifications

**Status:** Planner built and tested. Scheduling with expo-notifications is built but unverified on a device.

- Morning and evening prompts with times and frequency (daily, weekdays, 3 times a week, weekly), calendar reminders, an anniversary reminder, quiet hours (can cross midnight), and lock-screen previews (off by default).
- Permission is asked in context, only when the person turns something on. Denied and unsupported states are shown with a link to Settings.
- Android channels: Daily practice, Calendar, Private reminders (secret on the lock screen).
- Generic text by default. A test checks that no notification text mentions cycle or health topics. The plan is capped at 60, under the iOS limit of 64.
- Local notifications only. Partner push notifications (for example "your partner added an event") are not built and need a push service (Q10).

### Settings and account

**Status:** Built.

- Profile, notifications, appearance, app lock, privacy centre (where each data type lives and who sees it), and cycle data shortcut.
- Sign out (clears the planned notifications and closes the vault), sign out on all devices.
- Delete account: 14-day grace period, unlinks immediately, restore by signing in. Purge and restore are tested in the database.

### Backend (Supabase)

**Status:** Built and tested on Postgres 16 with an auth stub. Not yet applied to a live project.

- Migrations:
  - `20261127000001_core_schema.sql`
  - `20261127000002_couple_functions.sql`
  - `20261127000003_calendar_growth_coach_account.sql`
- Every table has RLS. Private data, couple-shared data and server-only data are kept apart. Security-definer RPCs use an empty `search_path`.
- `supabase/config.toml` exposes the schemas the app reads.
- pg_cron jobs (invitation expiry, account purge, usage pruning) are written as comments. They need enabling on the live project.

## How to run

```bash
npm install
cp .env.example .env          # leave Supabase values empty for preview mode
npx expo run:ios              # development build (needs Xcode); Expo Go is not enough
npm run check                 # typecheck, lint, tests
npm run test:db               # needs a local Postgres 16, see supabase/tests/README.md
```

## Device validation still needed

1. Run an EAS development build on an iPhone (iOS 17+). Check that SQLCipher opens and that the vault survives a restart.
2. Check HealthKit: the permission sheet, reading menstrual flow, an empty read on a fresh device, and the denied state.
3. Check Face ID app lock and the app-switcher cover.
4. Schedule notifications and confirm they fire, that quiet hours apply, and that lock-screen text is generic.
5. Apply the migrations to a Supabase staging project, deploy `ai-gateway` with `ANTHROPIC_API_KEY` set, and test two accounts on two phones (invite, accept, share, disconnect).
6. Run a screen-reader pass (VoiceOver and TalkBack) and a check at the largest text size.
