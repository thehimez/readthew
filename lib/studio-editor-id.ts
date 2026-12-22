import { z } from "zod";

const uuid = z.uuid();

export type StudioEditorId =
  | { mode: "create" }
  | { mode: "edit"; id: string }
  | { mode: "invalid" };

export function resolveStudioEditorId(value: string | null | undefined): StudioEditorId {
  if (!value?.trim()) return { mode: "create" };
  const parsed = uuid.safeParse(value);
  return parsed.success ? { mode: "edit", id: parsed.data } : { mode: "invalid" };
}
