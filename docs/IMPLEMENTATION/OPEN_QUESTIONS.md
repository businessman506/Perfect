# Open questions

These need an answer from Alex or a specialist. Until then, the default in brackets is what the code does.

| # | Question | Owner | Current default |
| --- | --- | --- | --- |
| Q1 | The uploaded PRD is a copy of the Technical Specification. Can you share the real PRD (FR-001 to FR-088)? | Alex | Built from the tech spec and UI spec. Some requirements may be missing. |
| Q2 | Which Supabase project (staging and production), and who holds the service-role key? | Alex | Preview mode. Nothing is deployed. |
| Q3 | Apple Developer team and bundle ID. Is `app.perfect.companion` right? | Alex | `app.perfect.companion`, iOS 17+. |
| Q4 | Device for HealthKit and SQLCipher validation. Can you run an EAS development build on an iPhone? | Alex | Module written, not compiled. |
| Q5 | AI provider account and budget. Is the Anthropic key in Supabase secrets, and are the quotas (30 per hour, 200 per day) right? | Alex | `claude-haiku-5-5`, quotas as listed. |
| Q6 | Safety review: categories, copy and regional helplines for the Coach and Growth. | Safety reviewer | Regex placeholder. Resources point to emergency services and findahelpline.com. |
| Q7 | Terms of service and privacy notice text, and the minimum age (18). | Legal | Toggle says the text is pending review. Age 18+. |
| Q8 | Growth content review. Is the draft exercise copy acceptable? | Content or clinical adviser | Draft copy, labelled educational and not therapy. |
| Q9 | Should cycle tracking support people who don't menstruate regularly (for example perimenopause or PCOS) with different estimate rules? | Product and clinical | Standard rules. Stale and insufficient states are shown honestly. |
| Q10 | Partner push notifications (for example "Sam added a date night"). Is a push service in scope? | Alex | Local notifications only. |
| Q11 | Interface languages beyond English? | Alex | English UI. The Coach replies in 6 languages. |
| Q12 | Invitation link domain. Universal links (`https://…/invite/<token>`) need a domain and an apple-app-site-association file. | Alex | `EXPO_PUBLIC_INVITE_BASE_URL`; the custom scheme `perfect://invite/<token>` works without a domain. |
| Q13 | Coach conversation history. Do you want opt-in storage later? | Alex | Not stored (`stored: false`, no table). |
| Q14 | Should a partner be able to add personal reminders to shared events they didn't create? | Product | Not yet. Shared events are read-only for the non-owner. |
| Q15 | Analytics. Is any product analytics wanted, and which vendor? | Alex | None. Cycle code can never import analytics (enforced by test). |
