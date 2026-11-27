import { router } from 'expo-router';
import { useState } from 'react';
import { AppText, Button, Notice, Screen, TextField } from '@/components/primitives';
import { emailSchema, firstError } from '@/lib/forms';
import { toAppError, userMessage } from '@/lib/errors';
import { backend } from '@/services';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const submit = async () => {
    const e = { email: firstError(emailSchema, email), password: password ? undefined : 'Enter your password.' };
    setErrors(e);
    setFormError(undefined);
    if (e.email || e.password) return;
    setBusy(true);
    try {
      await backend().signIn(email.trim(), password);
      // The root navigator moves on when the session changes.
    } catch (err) {
      setFormError(userMessage(toAppError(err)));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const e = firstError(emailSchema, email);
    if (e) return setErrors({ email: e });
    try {
      await backend().requestPasswordReset(email.trim());
      setResetSent(true);
    } catch (err) {
      setFormError(userMessage(toAppError(err)));
    }
  };

  return (
    <Screen title="Welcome back">
      {formError ? <Notice tone="caution" title={formError} /> : null}
      {resetSent ? <Notice tone="good" title="Check your email" body="If an account exists for that address, a reset link is on its way." /> : null}
      <TextField label="Email" value={email} onChangeText={setEmail} error={errors.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <TextField label="Password" value={password} onChangeText={setPassword} error={errors.password} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={submit} />
      <Button label="Sign in" onPress={submit} loading={busy} />
      <Button label="Forgot password?" variant="ghost" onPress={reset} />
      <Button label="Create an account instead" variant="ghost" onPress={() => router.replace('/sign-up')} />
      <AppText role="caption" tone="secondary">
        Signing in never shares your private notes or cycle records. Those stay on this device.
      </AppText>
    </Screen>
  );
}
