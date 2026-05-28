import { GoogleGenerativeAI } from "@google/generative-ai";
import type { CostBreakdown, FailureSimulationMode, ProviderAttempt, StageName } from "./types";
import { estimateCost, routingConfig, type ModelRoute } from "./routing";
import { nowIso, roughTokens } from "./utils";

const gemini = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export type ProviderResult<T> = {
  value: T;
  cost: CostBreakdown;
  providerRoute: ModelRoute;
  attempts: ProviderAttempt[];
};

export async function runProvider<T>(stage: StageName, prompt: string, generator: () => T, simulationMode: FailureSimulationMode = "off"): Promise<ProviderResult<T>> {
  const configuredRoute = routingConfig[stage].primary;
  const fallbackRoute = routingConfig[stage].fallback;
  const useMock = process.env.USE_MOCK_AI !== "false";
  const route: ModelRoute = useMock ? { provider: "mock", model: "mock-deterministic", logic: "flag_override" } : configuredRoute;
  const started = performance.now();

  let value!: T;

  if (useMock) {
    value = generator();
  } else {
    let text = "";

    try {
      if (route.provider === "groq") {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`
          },
          body: JSON.stringify({
            model: route.model,
            messages: [
              {
                role: "user",
                content: `Return ONLY valid JSON.\n\n${prompt}`
              }
            ],
            temperature: 0.2
          })
        });

        const data = await response.json();
        text = data.choices?.[0]?.message?.content || "";
      }

      else if (route.provider === "gemini") {
        const model = gemini.getGenerativeModel({
          model: "gemini-1.5-flash"
        });

        const response = await model.generateContent(
          `Return ONLY valid JSON.\n\n${prompt}`
        );

        text = response.response.text();
      }

      else if (route.provider === "openrouter") {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`
          },
          body: JSON.stringify({
            model: "openrouter/auto",
            messages: [
              {
                role: "user",
                content: `Return ONLY valid JSON.\n\n${prompt}`
              }
            ]
          })
        });

        const data = await response.json();
        text = data.choices?.[0]?.message?.content || "";
      }

      else {
        value = generator();
      }

      if (!value) {
        value = JSON.parse(text) as T;
      }

    } catch {
      value = generator();
    }
  }


  const inputTokens = roughTokens(prompt);
  const outputTokens = roughTokens(JSON.stringify(value));
  const shouldFallback = simulationMode === "bad_integration" && stage === "appSpec";
  const firstAttempt: ProviderAttempt = {
    stage,
    provider: route.provider,
    model: route.model,
    status: shouldFallback ? "fallback" : "success",
    statusCode: shouldFallback ? 429 : 200,
    latencyMs: Math.max(1, Math.round(performance.now() - started)),
    inputTokens,
    outputTokens: shouldFallback ? 0 : outputTokens,
    estimatedUsd: shouldFallback ? 0 : Number(estimateCost(route.model, inputTokens, outputTokens).toFixed(6)),
    reason: shouldFallback ? "Simulated 429 from primary provider; routed to fallback." : undefined,
    timestamp: nowIso()
  };
  const attempts = [firstAttempt];
  const finalRoute = shouldFallback ? (useMock ? { provider: "openrouter" as const, model: "openrouter/auto", logic: "flag_override" as const } : fallbackRoute) : route;
  if (shouldFallback) {
    attempts.push({
      stage,
      provider: finalRoute.provider,
      model: finalRoute.model,
      status: "success",
      statusCode: 200,
      latencyMs: 12,
      inputTokens,
      outputTokens,
      estimatedUsd: Number(estimateCost(finalRoute.model, inputTokens, outputTokens).toFixed(6)),
      reason: "Fallback route completed.",
      timestamp: nowIso()
    });
  }
  const lastAttempt = attempts[attempts.length - 1];
  return {
    value,
    providerRoute: finalRoute,
    attempts,
    cost: {
      provider: finalRoute.provider,
      model: finalRoute.model,
      inputTokens,
      outputTokens,
      estimatedUsd: lastAttempt.estimatedUsd
    }
  };
}
