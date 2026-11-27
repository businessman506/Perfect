# Database and row-level-security tests

These tests apply every migration in `supabase/migrations` to a fresh PostgreSQL database, then
act as different users to check the allow and deny matrix (tech spec 5.4, PV-01, PV-04, PV-10).

They need a PostgreSQL 15+ server. Set `PERFECT_TEST_DATABASE_URL` (default
`postgres://postgres:postgres@localhost:5432/postgres`) to a server where the user may create
databases, then run:

```bash
npm run test:db
```

`supabase-stub.sql` stands in for the Supabase `auth` schema and roles. It is for tests only.
Run the same suite against `supabase start` (the Supabase local stack) before each release gate.
