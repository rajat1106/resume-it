// Per-buddy model + effort choices (shared by the UI and the server).
import { z } from "zod";

export const MODEL_CHOICES = ["haiku", "sonnet", "opus"] as const;
export type ModelChoice = (typeof MODEL_CHOICES)[number];
export const MODEL_IDS: Record<ModelChoice, string> = {
  haiku: "claude-haiku-5-5",
  sonnet: "claude-sonnet-5-5",
  opus: "claude-opus-5-5",
};
export const MODEL_LABELS: Record<ModelChoice, string> = { haiku: "Haiku 5.5", sonnet: "Sonnet 5.5", opus: "Opus 5.5" };

export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

/** The buddies whose model you can choose (ids match AgentId in config.ts). */
export const PREF_AGENTS = ["parser", "scout", "quill", "sprout", "squint", "pip", "harvey"] as const;
export type PrefAgent = (typeof PREF_AGENTS)[number];
export const PREF_AGENT_LABELS: Record<PrefAgent, string> = {
  parser: "Scanner · parse CV",
  scout: "Rachel · ATS score",
  quill: "Mike · edit & revise",
  sprout: "Jessica · review",
  squint: "Louis · fact-check",
  pip: "Donna · recruiter",
  harvey: "Harvey · letter",
};

const Choice = z.object({ model: z.enum(MODEL_CHOICES), effort: z.enum(EFFORTS) });
export const AgentPrefsSchema = z.object(
  Object.fromEntries(PREF_AGENTS.map((a) => [a, Choice])) as Record<PrefAgent, typeof Choice>,
);
export type AgentPrefs = z.infer<typeof AgentPrefsSchema>;

const p = (model: ModelChoice, effort: (typeof EFFORTS)[number]) => ({ model, effort });

export const PRESETS: Record<"saver" | "balanced" | "best", { label: string; hint: string; prefs: AgentPrefs }> = {
  saver: {
    label: "Saver",
    hint: "Haiku for the reading and checking, Sonnet only for the writing. Uses the least of your plan.",
    prefs: {
      parser: p("haiku", "low"),
      scout: p("haiku", "low"),
      quill: p("sonnet", "medium"),
      sprout: p("haiku", "low"),
      squint: p("haiku", "medium"),
      pip: p("haiku", "low"),
      harvey: p("sonnet", "medium"),
    },
  },
  balanced: {
    label: "Balanced",
    hint: "Sonnet for judgement, Opus only where wording matters (editing, letters).",
    prefs: {
      parser: p("haiku", "low"),
      scout: p("sonnet", "medium"),
      quill: p("opus", "medium"),
      sprout: p("sonnet", "low"),
      squint: p("sonnet", "medium"),
      pip: p("sonnet", "low"),
      harvey: p("opus", "medium"),
    },
  },
  best: {
    label: "Best",
    hint: "Opus for writing and fact-checking, Sonnet at high effort elsewhere. Uses the most.",
    prefs: {
      parser: p("sonnet", "low"),
      scout: p("sonnet", "high"),
      quill: p("opus", "high"),
      sprout: p("sonnet", "high"),
      squint: p("opus", "high"),
      pip: p("sonnet", "medium"),
      harvey: p("opus", "high"),
    },
  },
};

/** Relative usage per token, from API list prices (Sonnet = 1). A rough guide to plan usage too. */
export const RELATIVE_COST: Record<ModelChoice, string> = { haiku: "≈1/20×", sonnet: "1×", opus: "≈2×" };
