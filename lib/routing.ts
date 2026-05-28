import type { StageName } from "./types";

export type ProviderId = "openai" | "anthropic" | "groq" | "gemini" | "google_ai" | "deepseek" | "openrouter" | "mistral" | "mock";

export type ModelRoute = {
  provider: ProviderId;
  model: string;
  logic: "cost_threshold" | "latency_threshold" | "flag_override";
  maxCostUsd?: number;
  maxLatencyMs?: number;
};

export const routingConfig: Record<StageName | "repair", { primary: ModelRoute; fallback: ModelRoute }> = {
  intent: {
    primary: { provider: "groq", model: "llama-3.1-8b-instant", logic: "latency_threshold", maxLatencyMs: 1800 },
    fallback: { provider: "openai", model: "gpt-4o-mini", logic: "cost_threshold", maxCostUsd: 0.002 }
  },
  schema: {
    primary: { provider: "openai", model: "gpt-4o", logic: "flag_override" },
    fallback: { provider: "deepseek", model: "deepseek-v2", logic: "cost_threshold", maxCostUsd: 0.02 }
  },
  appSpec: {
    primary: { provider: "anthropic", model: "claude-3-5-sonnet", logic: "flag_override" },
    fallback: { provider: "gemini", model: "gemini-1.5-pro", logic: "cost_threshold", maxCostUsd: 0.02 }
  },
  repair: {
    primary: { provider: "openai", model: "gpt-4o-mini", logic: "cost_threshold", maxCostUsd: 0.004 },
    fallback: { provider: "openrouter", model: "openrouter/auto", logic: "flag_override" }
  }
};

export const COST_TABLE: Record<string, { inputPerMillion: number; outputPerMillion: number }> = {
  "gpt-4o": { inputPerMillion: 5, outputPerMillion: 15 },
  "gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
  "claude-3-5-sonnet": { inputPerMillion: 3, outputPerMillion: 15 },
  "claude-3-haiku": { inputPerMillion: 0.25, outputPerMillion: 1.25 },
  "llama-3.1-8b-instant": { inputPerMillion: 0.05, outputPerMillion: 0.08 },
  "gemini-1.5-flash": { inputPerMillion: 0.075, outputPerMillion: 0.3 },
  "gemini-1.5-pro": { inputPerMillion: 3.5, outputPerMillion: 10.5 },
  "deepseek-v2": { inputPerMillion: 0.14, outputPerMillion: 0.28 },
  "mistral-large": { inputPerMillion: 2, outputPerMillion: 6 },
  "openrouter/auto": { inputPerMillion: 1, outputPerMillion: 3 },
  "mock-deterministic": { inputPerMillion: 0, outputPerMillion: 0 }
};

export function estimateCost(model: string, inputTokens: number, outputTokens: number) {
  const rate = COST_TABLE[model] ?? COST_TABLE["openrouter/auto"];
  return (inputTokens / 1_000_000) * rate.inputPerMillion + (outputTokens / 1_000_000) * rate.outputPerMillion;
}
