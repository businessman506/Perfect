/* eslint-env jest */
/**
 * Row-level-security and couple-lifecycle tests against a real PostgreSQL server.
 * Covers PV-01 (no cycle vocabulary), PV-04 (allow/deny matrix), partner disconnect revocation,
 * invitation abuse cases (5.6 Linking) and account deletion (PV-10).
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const BASE_URL = process.env.PERFECT_TEST_DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/postgres';
const DB_NAME = `perfect_test_${process.pid}`;
const MIGRATIONS = path.join(__dirname, '..', 'migrations');

let admin;
let db;

function dbUrl(name) {
  const u = new URL(BASE_URL);
  u.pathname = `/${name}`;
  return u.toString();
}

beforeAll(async () => {
  admin = new Client({ connectionString: BASE_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${DB_NAME}`);
  await admin.query(`create database ${DB_NAME}`);
  db = new Client({ connectionString: dbUrl(DB_NAME) });
  await db.connect();
  await db.query(fs.readFileSync(path.join(__dirname, 'supabase-stub.sql'), 'utf8'));
  for (const file of fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.query(fs.readFileSync(path.join(MIGRATIONS, file), 'utf8'));
  }
});

afterAll(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${DB_NAME}`);
  await admin?.end();
});

async function createUser(email, name) {
  const { rows } = await db.query('insert into auth.users (email) values ($1) returning id', [email]);
  const id = rows[0].id;
  await db.query('insert into core.profiles (user_id, display_name) values ($1, $2)', [id, name]);
  return id;
}

/** Runs fn inside a transaction as the given user (or anon when uid is null). */
async function as(uid, fn) {
  await db.query('begin');
  try {
    await db.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid || '']);
    const result = await fn({
      q: (sql, params) => db.query(sql, params),
    });
    await db.query('commit');
    return result;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

async function expectError(promise, pattern) {
  await expect(promise).rejects.toThrow(pattern);
}

describe('schema guarantees', () => {
  test('PV-01: no server table or column uses cycle vocabulary', async () => {
    const { rows } = await db.query(`
      select table_schema, table_name, column_name from information_schema.columns
      where table_schema in ('core','calendar','growth','coach','app','public')
        and (column_name ~* '(menstru|period_|cycle|ovulat|fertil|luteal|follicul|flow)'
          or table_name ~* '(menstru|cycle|ovulat|fertil)')`);
    expect(rows).toEqual([]);
  });

  test('every table in app schemas has row-level security enabled', async () => {
    const { rows } = await db.query(`
      select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in ('core','calendar','growth','coach') and not c.relrowsecurity`);
    expect(rows).toEqual([]);
  });

  test('anonymous callers cannot read any table or call couple functions', async () => {
    await expectError(as(null, ({ q }) => q('select * from core.profiles')), /permission denied/);
    await expectError(as(null, ({ q }) => q('select public.create_invitation()')), /permission denied/);
  });
});

describe('profiles and private data', () => {
  let alice;
  let bob;
  beforeAll(async () => {
    alice = await createUser('alice@example.test', 'Alice');
    bob = await createUser('bob@example.test', 'Bob');
  });

  test('a user reads only their own profile', async () => {
    const rows = await as(alice, async ({ q }) => (await q('select user_id from core.profiles')).rows);
    expect(rows.map((r) => r.user_id)).toEqual([alice]);
  });

  test('a user cannot update another profile', async () => {
    const res = await as(alice, ({ q }) => q(`update core.profiles set display_name = 'x' where user_id = $1`, [bob]));
    expect(res.rowCount).toBe(0);
  });

  test('a user cannot insert private rows for someone else', async () => {
    await expectError(
      as(alice, ({ q }) => q('insert into core.notification_prefs (user_id) values ($1)', [bob])),
      /row-level security/,
    );
  });

  test('audit and AI usage logs are not readable by clients', async () => {
    await expectError(as(alice, ({ q }) => q('select * from core.audit_log')), /permission denied/);
    await expectError(as(alice, ({ q }) => q('select * from core.ai_usage_events')), /permission denied/);
  });
});

describe('couple lifecycle', () => {
  let maya;
  let sam;
  let eve;
  let token;
  let coupleId;

  beforeAll(async () => {
    maya = await createUser('maya@example.test', 'Maya');
    sam = await createUser('sam@example.test', 'Sam');
    eve = await createUser('eve@example.test', 'Eve');
  });

  test('a single person can create a couple and use shared goals before a partner joins', async () => {
    coupleId = await as(maya, async ({ q }) => (await q('select public.create_couple() as id')).rows[0].id);
    await as(maya, ({ q }) =>
      q(`insert into core.shared_goals (couple_id, created_by, title) values ($1, $2, 'Weekly walk')`, [coupleId, maya]),
    );
    const goals = await as(maya, async ({ q }) => (await q('select title from core.shared_goals')).rows);
    expect(goals).toEqual([{ title: 'Weekly walk' }]);
  });

  test('the invitation token is returned once and only its hash is stored', async () => {
    const row = await as(maya, async ({ q }) => (await q('select * from public.create_invitation()')).rows[0]);
    token = row.token;
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    const stored = await db.query('select token_hash from core.invitations where id = $1', [row.invitation_id]);
    expect(stored.rows[0].token_hash).not.toEqual(token);
    expect(stored.rows[0].token_hash).toHaveLength(64);
  });

  test('the inviter cannot accept their own invitation', async () => {
    await expectError(as(maya, ({ q }) => q('select public.accept_invitation($1)', [token])), /conflict/);
  });

  test('a wrong token is rejected with a uniform not-found', async () => {
    await expectError(as(sam, ({ q }) => q('select public.accept_invitation($1)', ['0'.repeat(64)])), /not_found/);
  });

  test('before linking, an outsider sees none of the couple data', async () => {
    const goals = await as(sam, async ({ q }) => (await q('select * from core.shared_goals')).rows);
    expect(goals).toEqual([]);
  });

  test('preview shows only the inviter name; accepting links the couple', async () => {
    const preview = await as(sam, async ({ q }) => (await q('select * from public.preview_invitation($1)', [token])).rows);
    expect(preview[0].inviter_name).toBe('Maya');
    const linked = await as(sam, async ({ q }) => (await q('select public.accept_invitation($1) as id', [token])).rows[0].id);
    expect(linked).toBe(coupleId);
    const partner = await as(sam, async ({ q }) => (await q('select display_name from public.get_partner()')).rows);
    expect(partner).toEqual([{ display_name: 'Maya' }]);
  });

  test('a used invitation cannot be reused by a third person', async () => {
    await expectError(as(eve, ({ q }) => q('select public.accept_invitation($1)', [token])), /not_found/);
  });

  test('linking shares co-owned items but not private profiles or preferences', async () => {
    const goals = await as(sam, async ({ q }) => (await q('select title from core.shared_goals')).rows);
    expect(goals).toEqual([{ title: 'Weekly walk' }]);
    await as(maya, ({ q }) =>
      q(`insert into core.relationship_profiles (user_id, love_languages) values ($1, '{quality_time}')`, [maya]),
    );
    const prefsHidden = await as(sam, async ({ q }) => (await q('select * from core.relationship_profiles where user_id = $1', [maya])).rows);
    expect(prefsHidden).toEqual([]);
    const profiles = await as(sam, async ({ q }) => (await q('select user_id from core.profiles')).rows);
    expect(profiles.map((r) => r.user_id)).toEqual([sam]);
  });

  test('preferences become visible only after the owner turns sharing on', async () => {
    await as(maya, ({ q }) => q('update core.relationship_profiles set share_with_partner = true where user_id = $1', [maya]));
    const prefs = await as(sam, async ({ q }) => (await q('select love_languages from core.relationship_profiles where user_id = $1', [maya])).rows);
    expect(prefs).toEqual([{ love_languages: ['quality_time'] }]);
    const eveView = await as(eve, async ({ q }) => (await q('select * from core.relationship_profiles')).rows);
    expect(eveView).toEqual([]);
  });

  test('private events stay private; shared events are visible to the partner only', async () => {
    await as(maya, ({ q }) =>
      q(
        `insert into calendar.events (owner_id, couple_id, title, all_day, local_date, time_zone, visibility)
         values ($1, $2, 'Surprise planning', true, '2026-12-01', 'Europe/London', 'private'),
                ($1, $2, 'Dinner together', true, '2026-12-05', 'Europe/London', 'shared')`,
        [maya, coupleId],
      ),
    );
    const samSees = await as(sam, async ({ q }) => (await q('select title from calendar.events order by title')).rows);
    expect(samSees).toEqual([{ title: 'Dinner together' }]);
    const eveSees = await as(eve, async ({ q }) => (await q('select title from calendar.events')).rows);
    expect(eveSees).toEqual([]);
  });

  test('an outsider cannot create a shared event in someone else couple', async () => {
    await expectError(
      as(eve, ({ q }) =>
        q(
          `insert into calendar.events (owner_id, couple_id, title, all_day, local_date, time_zone, visibility)
           values ($1, $2, 'Intrusion', true, '2026-12-01', 'UTC', 'shared')`,
          [eve, coupleId],
        ),
      ),
      /row-level security/,
    );
  });

  test('a second invitation while linked is refused', async () => {
    await expectError(as(maya, ({ q }) => q('select * from public.create_invitation()')), /conflict/);
  });

  test('unlinking revokes the partner access to shared items at once', async () => {
    await as(sam, ({ q }) => q('select public.unlink_couple()'));
    const mayaGoals = await as(maya, async ({ q }) => (await q('select * from core.shared_goals')).rows);
    const samGoals = await as(sam, async ({ q }) => (await q('select * from core.shared_goals')).rows);
    const samEvents = await as(sam, async ({ q }) => (await q('select * from calendar.events')).rows);
    const samPrefs = await as(sam, async ({ q }) => (await q('select * from core.relationship_profiles where user_id = $1', [maya])).rows);
    const partner = await as(maya, async ({ q }) => (await q('select * from public.get_partner()')).rows);
    expect(mayaGoals).toEqual([]);
    expect(samGoals).toEqual([]);
    expect(samEvents).toEqual([]);
    expect(samPrefs).toEqual([]);
    expect(partner).toEqual([]);
    // Each person keeps their own private data.
    const mayaPrivate = await as(maya, async ({ q }) => (await q(`select title from calendar.events where visibility = 'private'`)).rows);
    expect(mayaPrivate).toEqual([{ title: 'Surprise planning' }]);
  });

  test('after unlinking, a person can start a new couple', async () => {
    const id = await as(maya, async ({ q }) => (await q('select public.create_couple() as id')).rows[0].id);
    expect(id).not.toBe(coupleId);
  });
});

describe('invitation limits and expiry', () => {
  test('invitations are rate limited to five per day', async () => {
    const zoe = await createUser('zoe@example.test', 'Zoe');
    for (let i = 0; i < 5; i++) await as(zoe, ({ q }) => q('select * from public.create_invitation()'));
    await expectError(as(zoe, ({ q }) => q('select * from public.create_invitation()')), /rate_limited/);
  });

  test('expired invitations cannot be accepted', async () => {
    const ian = await createUser('ian@example.test', 'Ian');
    const kim = await createUser('kim@example.test', 'Kim');
    const row = await as(ian, async ({ q }) => (await q('select * from public.create_invitation()')).rows[0]);
    await db.query(`update core.invitations set expires_at = now() - interval '1 minute' where id = $1`, [row.invitation_id]);
    await expectError(as(kim, ({ q }) => q('select public.accept_invitation($1)', [row.token])), /not_found/);
    const { rows } = await db.query('select app.expire_invitations() as n');
    expect(rows[0].n).toBeGreaterThanOrEqual(1);
  });

  test('declining records no reason and closes the invitation', async () => {
    const lea = await createUser('lea@example.test', 'Lea');
    const max = await createUser('max@example.test', 'Max');
    const row = await as(lea, async ({ q }) => (await q('select * from public.create_invitation()')).rows[0]);
    await as(max, ({ q }) => q('select public.decline_invitation($1)', [row.token]));
    await expectError(as(max, ({ q }) => q('select public.accept_invitation($1)', [row.token])), /not_found/);
  });
});

describe('account deletion (PV-10)', () => {
  test('deletion unlinks at once and the purge job removes every row after the window', async () => {
    const ana = await createUser('ana@example.test', 'Ana');
    const ben = await createUser('ben@example.test', 'Ben');
    const inv = await as(ana, async ({ q }) => (await q('select * from public.create_invitation()')).rows[0]);
    await as(ben, ({ q }) => q('select public.accept_invitation($1)', [inv.token]));
    await as(ana, ({ q }) => q(`insert into core.notification_prefs (user_id) values ($1)`, [ana]));
    await as(ana, ({ q }) => q(`insert into growth.exercise_progress (user_id, content_id, state) values ($1, 'nvc', 'started')`, [ana]));
    await as(ana, ({ q }) => q('select public.request_account_deletion()'));
    const partner = await as(ben, async ({ q }) => (await q('select * from public.get_partner()')).rows);
    expect(partner).toEqual([]);

    // Inside the window nothing is purged and the account can be restored.
    let purged = await db.query('select app.purge_due_accounts() as n');
    expect(purged.rows[0].n).toBe(0);

    await db.query(`update core.deletion_requests set purge_after = now() - interval '1 second' where user_id = $1`, [ana]);
    purged = await db.query('select app.purge_due_accounts() as n');
    expect(purged.rows[0].n).toBe(1);
    for (const [table, col] of [
      ['core.profiles', 'user_id'],
      ['core.notification_prefs', 'user_id'],
      ['growth.exercise_progress', 'user_id'],
      ['core.couple_members', 'user_id'],
      ['core.consents', 'user_id'],
    ]) {
      const { rows } = await db.query(`select count(*)::int as n from ${table} where ${col} = $1`, [ana]);
      expect({ table, n: rows[0].n }).toEqual({ table, n: 0 });
    }
  });

  test('restore cancels a pending deletion inside the window', async () => {
    const cal = await createUser('cal@example.test', 'Cal');
    await as(cal, ({ q }) => q('select public.request_account_deletion()'));
    await as(cal, ({ q }) => q('select public.restore_account()'));
    const { rows } = await db.query('select deleted_at from core.profiles where user_id = $1', [cal]);
    expect(rows[0].deleted_at).toBeNull();
  });
});
