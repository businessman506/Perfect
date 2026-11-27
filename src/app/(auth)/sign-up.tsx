import { router } from 'expo-router';
import { useState } from 'react';
import { AppText, Button, Notice, Screen, TextField, ToggleRow } from '@/components/primitives';
import { validateSignUp, type SignUpErrors } from '@/lib/forms';
import { toAppError, userMessage } from '@/lib/errors';
import { backend } from '@/services';

export default function SignUp() {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ageConfirmed, setAge] = useState(false);
  const [termsAccepted, setTerms] = useState(false);
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [formError, setFormError] = useState<string>();
  const [confirmEmail, setConfirmEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const values = { displayName, email: email.trim(), password, ageConfirmed, termsAccepted };
    const e = validateSignUp(values);
    setErrors(e);
    setFormError(undefined);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await backend().signUp(values);
      if (r.needsEmailConfirmation) setConfirmEmail(true);
    } catch (err) {
      setFormError(userMessage(toAppError(err)));
    } finally {
      setBusy(false);
    }
  };

  if (confirmEmail) {
    return (
      <Screen title="Confirm your email">
        <AppText role="body">We sent a confirmation link to {email.trim()}. Open it on this phone, then sign in.</AppText>
        <Button label="Go to sign in" onPress={() => router.replace('/sign-in')} />
      </Screen>
    );
  }

  return (
    <Screen title="Create your account" subtitle="You can start on your own. Inviting a partner is optional.">
      {formError ? <Notice tone="caution" title={formError} /> : null}
      <TextField label="Your name" value={displayName} onChangeText={setDisplayName} error={errors.displayName} maxLength={40} autoComplete="name" textContentType="givenName" />
      <TextField label="Email" value={email} onChangeText={setEmail} error={errors.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <TextField label="Password" helper="At least 10 characters." value={password} onChangeText={setPassword} error={errors.password} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      <ToggleRow title="I'm 18 or older" value={ageConfirmed} onChange={setAge} />
      {errors.ageConfirmed ? <AppText role="caption" tone="critical">{errors.ageConfirmed}</AppText> : null}
      <ToggleRow title="I accept the terms and privacy notice" subtitle="Legal text is pending review and is not final." value={termsAccepted} onChange={setTerms} />
      {errors.termsAccepted ? <AppText role="caption" tone="critical">{errors.termsAccepted}</AppText> : null}
      <Button label="Create account" onPress={submit} loading={busy} />
      <Button label="I already have an account" variant="ghost" onPress={() => router.replace('/sign-in')} />
    </Screen>
  );
}
