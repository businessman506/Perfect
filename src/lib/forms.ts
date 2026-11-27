/** Form validation shared by auth and profile screens. Messages are user-facing copy. */
import { z } from 'zod';

export const emailSchema = z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.');
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(128, 'Use 128 characters or fewer.');
export const displayNameSchema = z.string().trim().min(1, 'Enter the name you want to be called.').max(40, 'Keep your name under 40 characters.');

export function firstError<T>(schema: z.ZodType<T>, value: unknown): string | undefined {
  const r = schema.safeParse(value);
  return r.success ? undefined : r.error.issues[0]?.message;
}

export interface SignUpErrors {
  displayName?: string;
  email?: string;
  password?: string;
  ageConfirmed?: string;
  termsAccepted?: string;
}

export function validateSignUp(v: { displayName: string; email: string; password: string; ageConfirmed: boolean; termsAccepted: boolean }): SignUpErrors {
  const e: SignUpErrors = {
    displayName: firstError(displayNameSchema, v.displayName),
    email: firstError(emailSchema, v.email),
    password: firstError(passwordSchema, v.password),
    ageConfirmed: v.ageConfirmed ? undefined : 'PERFECT is for adults aged 18 and over.',
    termsAccepted: v.termsAccepted ? undefined : 'Accept the terms and privacy notice to continue.',
  };
  return Object.fromEntries(Object.entries(e).filter(([, m]) => m)) as SignUpErrors;
}
