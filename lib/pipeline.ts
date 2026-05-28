import type { AppIntent, AppSpec, DataSchema, FailureSimulationMode, GenerationJob, StageName, ValidationError } from "./types";
import { applyFailureSimulation, generateAppSpec, generateDataSchema, extractIntent } from "./mock-ai";
import { runProvider } from "./gateway";
import { repairAppSpec, repairDataSchema, structuralRepairJson } from "./repair";
import { nowIso } from "./utils";
import { validateAppSpec, validateDataSchema, validateIntent } from "./validation";

type Hooks = {
  onEvent?: (job: GenerationJob) => void;
};

export async function runPipeline(job: GenerationJob, hooks: Hooks = {}) {
  job.status = "running";
  job.updatedAt = nowIso();

  const fail = (stage: StageName, errors: ValidationError[]) => {
    job.status = "failed";
    job.error = errors;
    job.events.push({ type: "stage_failed", stage, timestamp: nowIso(), error: errors, repairLog: job.repairLog });
    hooks.onEvent?.(job);
  };

  const runStage = async <T>(stage: StageName, work: () => Promise<T>, validate: (value: T) => ValidationError[] | null) => {
    const started = performance.now();
    job.events.push({ type: "stage_start", stage, timestamp: nowIso() });
    hooks.onEvent?.(job);
    const value = await work();
    job.artifacts[stage] = { raw: job.artifacts[stage]?.raw ?? value, repaired: job.artifacts[stage]?.repaired, validationErrors: [] };
    const latencyMs = Math.round(performance.now() - started);
    job.latencyByStage[stage] = latencyMs;
    const errors = validate(value);
    if (errors) {
      job.artifacts[stage] = { ...(job.artifacts[stage] ?? {}), validationErrors: errors };
      fail(stage, errors);
      return { value, ok: false };
    }
    job.artifacts[stage] = { ...(job.artifacts[stage] ?? {}), final: value, validationErrors: [] };
    job.events.push({ type: "stage_complete", stage, timestamp: nowIso(), latencyMs, partialOutput: value, repairLog: job.repairLog });
    hooks.onEvent?.(job);
    return { value, ok: true };
  };

  const intentResult = await runStage("intent", async () => {
    const result = await runProvider("intent", job.prompt, () => extractIntent(job.prompt), job.simulationMode);
    job.costBreakdown.push(result.cost);
    job.providerAttempts.push(...result.attempts);
    const raw = applyFailureSimulation("intent", result.value, job.simulationMode);
    if (typeof raw === "string") {
      const repaired = structuralRepairJson(raw, "intent");
      job.repairLog.push(repaired.log);
      return repaired.value as AppIntent;
    }
    return raw as AppIntent;
  }, (value) => {
    const validation = validateIntent(value);
    if (validation.ok && validation.value) job.intent = validation.value;
    return validation.ok ? null : validation.errors;
  });
  if (!intentResult.ok || !job.intent) return job;

  const schemaResult = await runStage("schema", async () => {
    const result = await runProvider("schema", JSON.stringify(job.intent), () => generateDataSchema(job.intent!), job.simulationMode);
    job.costBreakdown.push(result.cost);
    job.providerAttempts.push(...result.attempts);
    let dataSchema = applyFailureSimulation("schema", result.value, job.simulationMode) as DataSchema;
    const validation = validateDataSchema(dataSchema);
    if (!validation.ok && validation.value) {
      const repair = repairDataSchema(validation.value, validation.errors);
      job.repairLog.push(...repair.log);
      dataSchema = repair.value;
      job.artifacts.schema = { raw: validation.value, repaired: dataSchema, final: dataSchema, validationErrors: validation.errors };
    }
    return dataSchema;
  }, (value) => {
    const validation = validateDataSchema(value);
    if (validation.ok && validation.value) job.dataSchema = validation.value;
    return validation.ok ? null : validation.errors;
  });
  if (!schemaResult.ok || !job.dataSchema) return job;

  const appSpecResult = await runStage("appSpec", async () => {
    const payload = JSON.stringify({ intent: job.intent, schema: job.dataSchema });
    const result = await runProvider("appSpec", payload, () => generateAppSpec(job.intent!, job.dataSchema!), job.simulationMode);
    job.costBreakdown.push(result.cost);
    job.providerAttempts.push(...result.attempts);
    let appSpec = applyFailureSimulation("appSpec", result.value, job.simulationMode) as AppSpec;
    const validation = validateAppSpec(appSpec, job.dataSchema!);
    if (!validation.ok && validation.value) {
      const repair = repairAppSpec(validation.value, job.dataSchema!, validation.errors);
      job.repairLog.push(...repair.log);
      appSpec = repair.value;
      job.artifacts.appSpec = { raw: validation.value, repaired: appSpec, final: appSpec, validationErrors: validation.errors };
    }
    return appSpec;
  }, (value) => {
    const validation = validateAppSpec(value, job.dataSchema!);
    if (validation.ok && validation.value) job.appSpec = validation.value;
    return validation.ok ? null : validation.errors;
  });
  if (!appSpecResult.ok || !job.appSpec) return job;

  job.status = "complete";
  job.updatedAt = nowIso();
  job.events.push({ type: "generation_complete", stage: "complete", timestamp: nowIso(), partialOutput: job.appSpec, repairLog: job.repairLog });
  hooks.onEvent?.(job);
  return job;
}

export function createJob(prompt: string, simulationMode: FailureSimulationMode = "off"): GenerationJob {
  return {
    id: crypto.randomUUID(),
    prompt,
    simulationMode,
    status: "queued",
    events: [],
    repairLog: [],
    costBreakdown: [],
    providerAttempts: [],
    artifacts: {},
    latencyByStage: {},
    createdAt: nowIso(),
    updatedAt: nowIso()
  };
}

export function applyManualRepair(stage: StageName, job: GenerationJob, errorHint: string) {
  if (stage === "schema" && job.dataSchema) {
    const repaired = repairDataSchema(job.dataSchema, [{ code: "manual_hint", message: errorHint, path: "", stage, severity: "error" }]);
    job.repairLog.push(...repaired.log);
    job.dataSchema = repaired.value;
  }
  if (stage === "appSpec" && job.appSpec && job.dataSchema) {
    const repaired = repairAppSpec(job.appSpec, job.dataSchema, [{ code: "manual_hint", message: errorHint, path: "", stage, severity: "error" }]);
    job.repairLog.push(...repaired.log);
    job.appSpec = repaired.value;
  }
  job.updatedAt = nowIso();
  return job;
}
