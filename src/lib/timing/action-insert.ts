// Server: write an Action row with classification computed at insert time.
// Append-only — never UPDATE. Stage A's trigger enforces this at the DB level.
import { db } from "@/db";
import { actions } from "@/db/schema/actions";
import type {
  ActionContext,
  AnswerConfidence,
  Outcome,
} from "@/db/enums";
import { classifyOutcome } from "./classification";

export type InsertActionInput = {
  userId: string;
  contentItemId: string;
  contentItemVersionId: string;       // spec §2.12: every action references a version
  context: ActionContext;
  contextSessionId: string | null;

  outcome: Outcome;
  selectedOptionIndex: number | null;
  timeSpentSeconds: number;

  targetSeconds: number;              // from the version (canonical at read time)
  correctOptionIndex: number;         // from the version

  answerConfidence: AnswerConfidence | null;
  wasMarkedGuess: boolean;
  eliminatedOptionIndices: number[];
};

export type InsertedAction = {
  id: string;
  outcomeClassification: ReturnType<typeof classifyOutcome>;
  wasWithinTarget: boolean;
};

export async function insertAction(input: InsertActionInput): Promise<InsertedAction> {
  const wasWithinTarget = input.timeSpentSeconds <= input.targetSeconds;
  const outcomeClassification = classifyOutcome({
    outcome: input.outcome,
    selectedOptionIndex: input.selectedOptionIndex,
    correctOptionIndex: input.correctOptionIndex,
    wasWithinTarget,
    wasMarkedGuess: input.wasMarkedGuess,
  });

  const [row] = await db
    .insert(actions)
    .values({
      userId: input.userId,
      contentItemId: input.contentItemId,
      contentItemVersionId: input.contentItemVersionId,
      context: input.context,
      contextSessionId: input.contextSessionId,
      outcome: input.outcome,
      outcomeClassification,
      selectedOptionIndex: input.selectedOptionIndex,
      timeSpentSeconds: input.timeSpentSeconds,
      wasWithinTarget,
      answerConfidence: input.answerConfidence,
      wasMarkedGuess: input.wasMarkedGuess,
      eliminatedOptionIndices: input.eliminatedOptionIndices,
    })
    .returning({ id: actions.id });

  return { id: row!.id, outcomeClassification, wasWithinTarget };
}
