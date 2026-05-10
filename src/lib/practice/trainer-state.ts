// TS types for the pacing trainer's content_session.state jsonb shape.
// Reuses the spec §7.1 SessionStateDoc shape from sessions.ts; the trainer
// uses a slimmer subset (no flagged_question_indices, no pause/resume).
import type { Module } from "@/db/enums";

export type TrainerSessionQuestion = {
  contentItemId: string;
  contentItemVersionId: string;
  // Mirrors the Action row once submitted; null until then.
  actionId: string | null;
  outcomeClassification: string | null;
};

export type TrainerSessionState = {
  module: Module;
  totalQuestions: number;
  questions: TrainerSessionQuestion[];
  currentQuestionIndex: number;
  startedAt: string;     // ISO
  status: "in_progress" | "submitted" | "abandoned";
  // Stage E's mock state has many more fields; the trainer only uses these.
};
