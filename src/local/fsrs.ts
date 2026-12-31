import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Grades,
  Rating,
  State,
  type Card,
  type Grade,
  type RecordLogItem,
} from 'ts-fsrs';

export { createEmptyCard, Rating, State, type Card, type Grade };

export function createScheduler(requestRetention = 0.9) {
  const clamped = Math.min(0.97, Math.max(0.75, Number(requestRetention) || 0.9));
  return fsrs(
    generatorParameters({
      request_retention: clamped,
      enable_fuzz: true,
      enable_short_term: true,
    })
  );
}

export function serializeCard(card: Card): string {
  return JSON.stringify(card);
}

export function deserializeCard(jsonStr: string): Card {
  const raw = JSON.parse(jsonStr) as Record<string, unknown>;
  const card: Card = {
    due: raw.due ? new Date(String(raw.due)) : new Date(),
    stability: Number(raw.stability ?? 0),
    difficulty: Number(raw.difficulty ?? 0),
    elapsed_days: Number(raw.elapsed_days ?? 0),
    scheduled_days: Number(raw.scheduled_days ?? 0),
    reps: Number(raw.reps ?? 0),
    lapses: Number(raw.lapses ?? 0),
    state: Number(raw.state ?? State.New) as State,
    last_review: raw.last_review ? new Date(String(raw.last_review)) : undefined,
  };
  return card;
}

export function formatIntervalCN(due: Date, now: Date): string {
  const diffMs = Math.max(0, due.getTime() - now.getTime());
  const diffMin = Math.round(diffMs / 60_000);
  if (diffMin < 1) return '<1分钟';
  if (diffMin < 60) return `${diffMin}分钟`;
  const diffHours = diffMs / 3_600_000;
  if (diffHours < 24) return `${Math.round(diffHours)}小时`;
  const diffDays = diffMs / 86_400_000;
  if (diffDays < 30) return `${Math.max(1, Math.round(diffDays))}天`;
  if (diffDays < 365) return `${(diffDays / 30).toFixed(1).replace(/\.0$/, '')}个月`;
  return `${(diffDays / 365).toFixed(1).replace(/\.0$/, '')}年`;
}

export interface IntervalPreview {
  label: string;
  due: string;
  state: number;
  scheduledDays: number;
}

export function getPreviewIntervals(
  card: Card,
  requestRetention = 0.9,
  now = new Date()
): Record<1 | 2 | 3 | 4, IntervalPreview> {
  const scheduler = createScheduler(requestRetention);
  const record = scheduler.repeat(card, now);
  const result = {} as Record<1 | 2 | 3 | 4, IntervalPreview>;
  for (const grade of Grades) {
    const item: RecordLogItem = record[grade];
    const g = grade as 1 | 2 | 3 | 4;
    result[g] = {
      label: formatIntervalCN(item.card.due, now),
      due: item.card.due.toISOString(),
      state: item.card.state,
      scheduledDays: item.card.scheduled_days,
    };
  }
  return result;
}

export function scheduleReview(
  card: Card,
  rating: 1 | 2 | 3 | 4,
  requestRetention = 0.9,
  now = new Date()
): RecordLogItem {
  const scheduler = createScheduler(requestRetention);
  const grade = rating as Grade;
  const record = scheduler.repeat(card, now);
  return record[grade];
}
