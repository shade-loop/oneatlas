import type { AppSpec, DataSchema, EntitySchema, RepairLogEntry, StageName, ValidationError } from "./types";
import { integrationRegistry } from "./integrations";
import { nowIso } from "./utils";
import { validateAppSpec, validateDataSchema } from "./validation";

type RepairOutcome<T> = {
  value: T;
  log: RepairLogEntry[];
  repaired: boolean;
};

function log(stage: StageName, strategy: RepairLogEntry["strategy"], errorInput: ValidationError[], outcome: RepairLogEntry["outcome"], notes: string, before?: unknown, after?: unknown): RepairLogEntry {
  return { stage, strategy, errorInput, outcome, notes, before, after, timestamp: nowIso() };
}

export function repairDataSchema(input: DataSchema, errors: ValidationError[]): RepairOutcome<DataSchema> {
  const copy: DataSchema = JSON.parse(JSON.stringify(input)) as DataSchema;
  const before = JSON.parse(JSON.stringify(input)) as DataSchema;
  const logs: RepairLogEntry[] = [];

  for (const entity of copy.entities) {
    if (!entity.fields.some((field) => field.name === "tenantId")) {
      entity.fields.splice(1, 0, { name: "tenantId", type: "string", nullable: false, isRelation: false, isPrimary: false, isUnique: false });
    }
  }
  logs.push(log("schema", "field", errors.filter((error) => error.code === "missing_tenant_id"), "repaired", "Inserted tenantId on entities missing the required tenancy field.", before, copy));

  const names = new Set(copy.entities.map((entity) => entity.name));
  for (const entity of copy.entities) {
    entity.relations = entity.relations.filter((relation) => names.has(relation.target));
  }
  for (const entity of copy.entities) {
    for (const relation of entity.relations) {
      const target = copy.entities.find((candidate) => candidate.name === relation.target);
      if (target && !target.relations.some((candidateRelation) => candidateRelation.target === entity.name)) {
        target.relations.push(reverseRelation(entity, relation.foreignKey));
      }
    }
  }
  logs.push(log("schema", "consistency", errors.filter((error) => error.code.includes("relation")), "repaired", "Removed unknown relation targets and inserted deterministic reverse relations.", before, copy));

  const validated = validateDataSchema(copy);
  if (!validated.ok) {
    logs.push(log("schema", "consistency", validated.errors, "failed", "Schema still invalid after deterministic repairs."));
    return { value: copy, log: logs, repaired: false };
  }
  return { value: copy, log: logs, repaired: true };
}

function reverseRelation(entity: EntitySchema, foreignKey: string) {
  return { type: "hasMany" as const, target: entity.name, foreignKey, onDelete: "set_null" as const };
}

export function repairAppSpec(input: AppSpec, dataSchema: DataSchema, errors: ValidationError[]): RepairOutcome<AppSpec> {
  const copy: AppSpec = JSON.parse(JSON.stringify(input)) as AppSpec;
  const before = JSON.parse(JSON.stringify(input)) as AppSpec;
  const logs: RepairLogEntry[] = [];
  const entityNames = new Set(dataSchema.entities.map((entity) => entity.name));
  const fallbackEntity = dataSchema.entities[0].name;

  for (const page of copy.pages) {
    if (!entityNames.has(page.boundEntity)) page.boundEntity = fallbackEntity;
    if (!copy.apiEndpoints.some((endpoint) => endpoint.boundEntity === page.boundEntity)) {
      copy.apiEndpoints.push({
        path: `/api/${page.boundEntity.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase()}`,
        method: "GET",
        handlerDescription: `List ${page.boundEntity} records by tenant`,
        boundEntity: page.boundEntity,
        authRequired: true,
        rateLimited: true
      });
    }
  }
  logs.push(log("appSpec", "consistency", errors.filter((error) => error.code.startsWith("page_")), "repaired", "Rebound invalid pages to known entities and added missing API endpoints.", before, copy));

  for (const hook of copy.integrationHooks) {
    const integration = integrationRegistry.find((item) => item.id === hook.integration);
    if (integration && !integration.actions.some((action) => action.id === hook.action)) hook.action = integration.actions[0].id;
    if (!entityNames.has(hook.trigger.entity)) hook.trigger.entity = fallbackEntity;
  }
  for (const workflow of copy.workflowStubs) {
    const integration = integrationRegistry.find((item) => item.id === workflow.integration);
    if (integration && !integration.actions.some((action) => action.id === workflow.action)) workflow.action = integration.actions[0].id;
    if (!entityNames.has(workflow.trigger.entity)) workflow.trigger.entity = fallbackEntity;
  }
  copy.integrationHooks = copy.integrationHooks.filter((hook) => {
    const integration = integrationRegistry.find((item) => item.id === hook.integration);
    return integration && integration.actions.some((action) => action.id === hook.action) && entityNames.has(hook.trigger.entity);
  });
  copy.workflowStubs = copy.workflowStubs.filter((workflow) => {
    const integration = integrationRegistry.find((item) => item.id === workflow.integration);
    return integration && integration.actions.some((action) => action.id === workflow.action) && entityNames.has(workflow.trigger.entity);
  });
  logs.push(log("appSpec", "consistency", errors.filter((error) => error.code.includes("hook") || error.code.includes("workflow")), "repaired", "Dropped hooks and workflows that referenced invalid integrations, actions, or entities.", before, copy));

  const validated = validateAppSpec(copy, dataSchema);
  if (!validated.ok) {
    logs.push(log("appSpec", "consistency", validated.errors, "failed", "AppSpec still invalid after deterministic repairs."));
    return { value: copy, log: logs, repaired: false };
  }
  return { value: copy, log: logs, repaired: true };
}

export function structuralRepairJson(raw: string, stage: StageName): { value: unknown; log: RepairLogEntry } {
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first >= 0 && last > first) {
    try {
      const value = JSON.parse(raw.slice(first, last + 1));
      return { value, log: log(stage, "structural", [], "repaired", "Extracted first balanced JSON object from malformed provider response.") };
    } catch {
      return { value: null, log: log(stage, "structural", [], "failed", "Could not parse JSON after extracting object-like substring.") };
    }
  }
  return { value: null, log: log(stage, "structural", [], "failed", "No JSON object boundaries found in provider response.") };
}
