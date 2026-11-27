import type { CheckInPreference, CommunicationStyle, ConflictStyle, FocusArea, LoveLanguage, RelationshipStage } from '@/services/types';

export const LABELS = {
  stage: { dating: 'Dating', committed: 'Committed', engaged: 'Engaged', married: 'Married', long_distance: 'Long distance', other: 'Other' } satisfies Record<RelationshipStage, string>,
  loveLanguage: { words: 'Words of affirmation', quality_time: 'Quality time', acts_of_service: 'Acts of service', gifts: 'Gifts', touch: 'Physical touch' } satisfies Record<LoveLanguage, string>,
  communication: { direct: 'Direct', gentle: 'Gentle', playful: 'Playful', reflective: 'Reflective' } satisfies Record<CommunicationStyle, string>,
  conflict: { talk_now: 'Talk it through now', time_to_think: 'Take time to think first', write_it_down: 'Write it down', with_humour: 'Lighten it with humour' } satisfies Record<ConflictStyle, string>,
  checkIn: { morning: 'Mornings', evening: 'Evenings', weekly: 'Once a week', as_needed: 'When needed' } satisfies Record<CheckInPreference, string>,
  focus: { communication: 'Communication', quality_time: 'Quality time', conflict: 'Handling conflict', intimacy: 'Intimacy', trust: 'Trust', fun: 'Fun', growth: 'Growing together', planning: 'Planning ahead' } satisfies Record<FocusArea, string>,
};

export function options<K extends string>(map: Record<K, string>) {
  return (Object.keys(map) as K[]).map((value) => ({ value, label: map[value] }));
}
