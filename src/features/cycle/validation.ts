import { compareDays, isLocalDay, type LocalDay } from '@/lib/dates';
import type { Period } from './engine';

export interface PeriodInput {
  startDate?: LocalDay | null;
  endDate?: LocalDay | null;
  notes?: string;
}

export const NOTES_MAX = 500;

/** Validation for CY-04 Log period. Messages are the spec's exact copy. */
export function validatePeriodInput(
  input: PeriodInput,
  existing: Period[],
  todayDay: LocalDay,
  editingId?: string,
): { ok: true } | { ok: false; field: 'startDate' | 'endDate' | 'notes'; message: string } {
  if (!input.startDate || !isLocalDay(input.startDate)) {
    return { ok: false, field: 'startDate', message: 'Choose the day your period started.' };
  }
  if (compareDays(input.startDate, todayDay) > 0) {
    return { ok: false, field: 'startDate', message: 'Choose today or an earlier date.' };
  }
  if (input.endDate) {
    if (!isLocalDay(input.endDate)) return { ok: false, field: 'endDate', message: 'Choose a valid end date.' };
    if (compareDays(input.endDate, input.startDate) < 0) {
      return { ok: false, field: 'endDate', message: "The end date can't be before the start date." };
    }
    if (compareDays(input.endDate, todayDay) > 0) {
      return { ok: false, field: 'endDate', message: 'Choose today or an earlier date.' };
    }
  }
  if (input.notes && input.notes.length > NOTES_MAX) {
    return { ok: false, field: 'notes', message: `Notes can be up to ${NOTES_MAX} characters.` };
  }
  const others = existing.filter((p) => p.id !== editingId && p.source === 'manual');
  if (others.some((p) => p.startDate === input.startDate)) {
    return { ok: false, field: 'startDate', message: 'A period starting on this day is already recorded.' };
  }
  const start = input.startDate;
  const end = input.endDate ?? input.startDate;
  const overlaps = others.some((p) => {
    const pEnd = p.endDate ?? p.startDate;
    return compareDays(start, pEnd) <= 0 && compareDays(p.startDate, end) <= 0;
  });
  if (overlaps) {
    return { ok: false, field: 'startDate', message: 'This overlaps a period you already recorded. Edit that one instead.' };
  }
  return { ok: true };
}
