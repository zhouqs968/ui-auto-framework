import { z } from 'zod';

export const PlanStepSchema = z.object({
  stepId: z.string(),
  skillId: z.string(),
  skillVersion: z.string(),
  args: z.record(z.unknown()).default({}),
  onFail: z.enum(['abort', 'heal_then_abort', 'continue']).default('heal_then_abort'),
  healPolicy: z.enum(['whitelist', 'none']).default('whitelist'),
  assertRefs: z.array(z.string()).default([]),
  timeoutMs: z.number().optional(),
});

export const PlanSchema = z.object({
  meta: z.object({
    caseId: z.string(),
    requirement: z.string(),
    tags: z.array(z.string()).default([]),
  }),
  steps: z.array(PlanStepSchema).min(1),
});

export type PlanStep = z.infer<typeof PlanStepSchema>;
export type Plan = z.infer<typeof PlanSchema>;

export function validatePlan(input: unknown): Plan {
  return PlanSchema.parse(input);
}

export function extractJsonFromText(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1].trim() : text.trim();
  return JSON.parse(raw);
}
