import { validateSignUp } from '@/lib/forms';

describe('sign-up validation', () => {
  const ok = { displayName: 'Sam', email: 'sam@example.com', password: 'correct horse', ageConfirmed: true, termsAccepted: true };
  test('accepts valid input', () => expect(validateSignUp(ok)).toEqual({}));
  test('requires adults and accepted terms', () => {
    const e = validateSignUp({ ...ok, ageConfirmed: false, termsAccepted: false });
    expect(e.ageConfirmed).toMatch(/18/);
    expect(e.termsAccepted).toBeDefined();
  });
  test('rejects bad email, short password and empty name', () => {
    const e = validateSignUp({ ...ok, displayName: '  ', email: 'nope', password: 'short' });
    expect(Object.keys(e).sort()).toEqual(['displayName', 'email', 'password']);
  });
});
