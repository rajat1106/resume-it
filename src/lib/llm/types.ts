import type { z } from "zod";
import type { AgentId } from "../config";
import type { Usage } from "../schema";

export type Turn = { role: "user" | "assistant"; content: string };

export type CompleteRequest = {
  agent: AgentId;
  label: string;
  system: string;
  messages: Turn[];
  /** When set, the provider must return JSON matching this schema. */
  schema?: z.ZodType;
  signal?: AbortSignal;
  /** Overrides from the user's model picker (full model id + effort). */
  model?: string;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  /** Streaming text callback (chat); optional. */
  onText?: (delta: string) => void;
};

export type CompleteResult = { text: string; usage: Usage };

export class AgentError extends Error {}

export type ProviderImpl = (req: CompleteRequest) => Promise<CompleteResult>;
