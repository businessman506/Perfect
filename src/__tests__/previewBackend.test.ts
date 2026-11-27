/**
 * Preview backend: the local, single-device stand-in used when no Supabase project is
 * configured. These tests check it behaves like the real contract where it can, and that it
 * refuses (rather than fakes) the features that need a server.
 */
jest.mock('expo-crypto', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use imports
  const nodeCrypto = require('crypto');
  return {
    randomUUID: () => nodeCrypto.randomUUID(),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: async (_alg: string, data: string) => nodeCrypto.createHash('sha256').update(data).digest('hex'),
  };
});

// eslint-disable-next-line import/first
import { PreviewBackend } from '@/services/previewBackend';
// eslint-disable-next-line import/first
import type { Backend } from '@/services/types';

const signUp = { email: 'Sam@Example.com', password: 'correct horse', displayName: 'Sam', ageConfirmed: true, termsAccepted: true };

describe('PreviewBackend', () => {
  let b: PreviewBackend;
  beforeEach(async () => {
    b = new PreviewBackend();
    await b.resetForTests();
  });

  test('sign up, sign out and sign in with the right password only', async () => {
    await b.signUp(signUp);
    expect((await b.getSession())?.email).toBe('sam@example.com');
    await b.signOut();
    expect(await b.getSession()).toBeNull();
    await expect(b.signIn('sam@example.com', 'wrong password')).rejects.toMatchObject({ code: 'unauthenticated' });
    await b.signIn('sam@example.com', 'correct horse');
    expect((await b.getProfile())?.displayName).toBe('Sam');
  });

  test('refuses under-18 sign up and duplicate accounts', async () => {
    await expect(b.signUp({ ...signUp, ageConfirmed: false })).rejects.toMatchObject({ code: 'invalid' });
    await b.signUp(signUp);
    await expect(b.signUp(signUp)).rejects.toMatchObject({ code: 'conflict' });
  });

  test('a single person can create a couple space and use shared features', async () => {
    await b.signUp(signUp);
    const couple = await b.createCouple();
    expect(couple.status).toBe('pending_partner');
    await b.saveGoal({ title: 'Weekend away' });
    expect((await b.listGoals()).map((g) => g.title)).toEqual(['Weekend away']);
    expect(await b.getPartner()).toBeNull();
  });

  test('relationship preferences are private by default', async () => {
    await b.signUp(signUp);
    const p = await b.saveRelationshipProfile({ focusAreas: ['trust'], loveLanguages: [], shareWithPartner: false });
    expect(p.shareWithPartner).toBe(false);
  });

  test('events save, bump version and delete', async () => {
    await b.signUp(signUp);
    const e = await b.saveEvent({ title: 'Dinner', kind: 'event', allDay: true, localDate: '2026-12-01', timeZone: 'UTC', visibility: 'private', recurrence: 'none', reminders: [60] });
    const e2 = await b.saveEvent({ ...e, title: 'Dinner out' }, e.id, e.version);
    expect(e2.version).toBe(e.version + 1);
    await expect(b.saveEvent({ ...e, title: 'stale' }, e.id, e.version)).rejects.toMatchObject({ code: 'conflict' });
    await b.deleteEvent(e.id);
    expect(await b.listEvents()).toEqual([]);
  });

  test('invitations and the Coach are refused, not simulated', async () => {
    await b.signUp(signUp);
    await b.createCouple();
    await expect(b.createInvitation()).rejects.toMatchObject({ code: 'not_configured' });
    await expect((b as Backend).askCoach({ text: 'hi', context: 'everyday', language: 'en', action: 'generate' })).rejects.toMatchObject({ code: 'not_configured' });
  });
});
