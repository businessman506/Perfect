# Repository audit (Phase 0)

Date: 27 November 2026 · Branch: `feat/mvp-foundation`

## 1. What the repository contained before this work

| Item | State |
| --- | --- |
| Commits | One: `27337ac Initial commit` |
| Files | `README.md` containing only `# Perfect` |
| App code, config, dependencies | None |
| CI, tests, infrastructure | None |

This is a new project, so there was no existing work to keep, migrate or protect. The only file was the README, and it was replaced with project documentation.

## 2. Source documents reviewed

These are the project files (not in the repository):

- **PERFECT — Product Requirements Document.docx.** The uploaded file is a second copy of the Technical Specification Set, not the PRD. Requirement IDs it mentions (FR-0xx) could not be checked against the PRD text. See OPEN_QUESTIONS Q1.
- **PERFECT — Technical Specification Set.** Covers gaps, architecture, database, API, privacy and security. This was the main source for the data model, RLS, privacy classes, cycle rules and AI gateway.
- **PERFECT — UI/UX Design Specification (iOS and Android).** Covers navigation (five tabs), design tokens, component inventory, screen states and copy for the cycle screens (CY-01 to CY-08).

## 3. Technology chosen and pinned versions

| Area | Choice | Version |
| --- | --- | --- |
| Runtime | Expo SDK | 58 (`expo ~58.1.0`) |
| UI | React Native / React | 0.88.1 / 19.3.0 |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) | ~6.0.3 |
| Navigation | Expo Router (native tabs, protected stacks, typed routes) | ~58.0.33 |
| State | zustand (+ persist) | 5.1.0 |
| Validation | zod | 4.6.7 |
| Backend | Supabase (Postgres, RLS, Auth, Edge Functions) | supabase-js 2.119.2 |
| Encrypted local store | expo-sqlite with SQLCipher | SDK 58 |
| Secrets on device | expo-secure-store (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) | SDK 58 |
| Health | Local Expo module `modules/perfect-healthkit` (Swift, read-only) | — |
| AI | Anthropic SDK in a Supabase Edge Function (Deno) | @anthropic-ai/sdk 1.14.0 |
| Tests | Jest 30 + jest-expo; `pg` against Postgres 16 for database tests | — |

## 4. Functionality: existing vs. missing at audit time

Nothing existed. Everything in DEVELOPMENT_STATUS.md was built in this branch.

## 5. Technical limitations in this environment

| Limitation | Effect |
| --- | --- |
| No macOS, Xcode or iOS device | The HealthKit module, SQLCipher on device, Face ID and native builds can't be compiled or run here. |
| No Android SDK or emulator | Android native builds can't be run. The Android JavaScript bundle is exported and checked. |
| No Supabase project or keys | Migrations are tested against plain Postgres 16 with a Supabase auth stub (`supabase/tests/supabase-stub.sql`), not a live project. |
| No Anthropic API key | The AI gateway is tested with a provider stub. The live model call has never run. |
| Proxy blocks docs.expo.dev and the Expo version API | Expo APIs were checked against the installed package typings. `npx expo install` was run with `EXPO_OFFLINE=1`. |

## 6. Dependencies of note

- `expo-dev-client` is needed because the app uses native modules that Expo Go doesn't include (SQLCipher, HealthKit, local authentication).
- `react-native-url-polyfill` is needed for supabase-js on React Native.
- `pg` and `@anthropic-ai/sdk` are dev dependencies. The SDK is used for gateway typings and tests only, and never ships in the app bundle.

## 7. Risks

| Risk | Mitigation |
| --- | --- |
| HealthKit module has never been compiled | Treat as unverified. See OPEN_QUESTIONS Q4. Manual tracking works without it. |
| SQLCipher keying is untested on device | Unit tests use an in-memory repository. Device test plan is in DEVELOPMENT_STATUS. |
| Safety screening is regex-based | Labelled as a placeholder. It needs safety-reviewer sign-off before launch (Q6). |
| Legal copy (terms, privacy notice) is absent | The sign-up toggle says the text is pending review (Q7). |
| Missing PRD | Some requirements may be missing or misread (Q1). |
| Expo SDK 58 APIs drift quickly | Versions are pinned. The JS bundle is exported for iOS and Android as a smoke check. |

## 8. Recommended implementation sequence (as followed)

1. Foundation: config, errors, theme tokens, primitives, navigation shell with exactly five tabs.
2. Database: schemas, RLS, couple lifecycle RPCs, plus security tests before any UI.
3. Privacy-critical device code: cycle engine, encrypted vault, HealthKit bridge, plus a static privacy scan.
4. AI gateway, server-side only.
5. Screens per module: auth, onboarding, Home, My Couple, Cycle, Coach, Calendar, Growth, Notifications, Settings.
6. Checks: typecheck, lint, unit, database and bundle export.
7. Next (needs Alex's accounts): Supabase project, EAS development build, device QA, e2e tests.
