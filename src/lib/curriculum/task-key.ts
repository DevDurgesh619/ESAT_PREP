// Deterministic keys for task-generation idempotency.
//
// A task's deterministic key is a string built from (taskType, scope, bucket).
// The curriculum generator skips inserting a new task if a pending/in_progress
// task with the same key already exists for the user. Keys are stored on
// `content_filter.metadata.task_key` so they're queryable via JSONB.
//
// Scopes (per task type):
//   practice_set:  { module }
//   mock:          { module }
//   review:        { topicId }
//   rest:          { date }     // YYYY-MM-DD
//   diagnostic:    {}           // global per user
//   lesson:        { module }
//
// Buckets:
//   practice_set: weekly (`weekof:YYYY-WW`)
//   review:       weekly (`weekof:YYYY-WW`)
//   mock:         scope-stable (`after_practice`)
//   rest:         daily (`day:YYYY-MM-DD`)
//   diagnostic:   stable (`once`)

export function weekOfBucket(d: Date = new Date()): string {
  // ISO week (year + ISO week number, 1..53).
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayOfWeek = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayOfWeek);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `weekof:${date.getUTCFullYear()}-${weekNum.toString().padStart(2, "0")}`;
}

export function dayBucket(d: Date = new Date()): string {
  const y = d.getUTCFullYear();
  const m = (d.getUTCMonth() + 1).toString().padStart(2, "0");
  const day = d.getUTCDate().toString().padStart(2, "0");
  return `day:${y}-${m}-${day}`;
}

export function taskKeyForPracticeSet(module: string, when: Date = new Date()): string {
  return `practice_set:${module}:${weekOfBucket(when)}`;
}

export function taskKeyForMock(module: string): string {
  return `mock:${module}:after_practice`;
}

export function taskKeyForReview(topicId: string, when: Date = new Date()): string {
  return `review:${topicId}:${weekOfBucket(when)}`;
}

export function taskKeyForRest(when: Date = new Date()): string {
  return `rest:${dayBucket(when)}`;
}

export function taskKeyForDiagnostic(): string {
  return `diagnostic:once`;
}
