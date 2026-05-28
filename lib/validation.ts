import { ZodError, type ZodSchema } from "zod";
import { appIntentSchema, appSpecSchema, dataSchemaSchema, type AppIntent, type AppSpec, type DataSchema, type StageName, type ValidationError, type ValidationResult } from "./types";
import { findIntegration, hasIntegrationAction } from "./integrations";

function fromZod(stage: StageName, error: ZodError): ValidationError[] {
  return error.issues.map((issue) => ({
    code: issue.code,
    message: issue.message,
    path: issue.path.join("."),
    stage,
    severity: "error"
  }));
}

function parseWith<T>(stage: StageName, schema: ZodSchema<T>, value: unknown): ValidationResult<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, errors: fromZod(stage, parsed.error) };
  }
  return { ok: true, value: parsed.data, errors: [] };
}

export function validateIntent(value: unknown): ValidationResult<AppIntent> {
  return parseWith("intent", appIntentSchema, value);
}

export function validateDataSchema(value: unknown): ValidationResult<DataSchema> {
  const base = parseWith("schema", dataSchemaSchema, value);
  if (!base.ok || !base.value) return base;

  const errors: ValidationError[] = [];
  const names = new Set(base.value.entities.map((entity) => entity.name));
  for (const entity of base.value.entities) {
    if (!entity.fields.some((field) => field.name === "tenantId")) {
      errors.push({ code: "missing_tenant_id", message: `${entity.name} must include tenantId`, path: `entities.${entity.name}.fields`, stage: "schema", severity: "error" });
    }
    for (const relation of entity.relations) {
      if (!names.has(relation.target)) {
        errors.push({ code: "unknown_relation_target", message: `${entity.name} references missing entity ${relation.target}`, path: `entities.${entity.name}.relations`, stage: "schema", severity: "error" });
      }
      const reverse = base.value.entities.find((candidate) => candidate.name === relation.target)?.relations.some((candidateRelation) => candidateRelation.target === entity.name);
      if (names.has(relation.target) && !reverse) {
        errors.push({ code: "relation_not_bidirectional", message: `${entity.name} relation to ${relation.target} has no reverse relation`, path: `entities.${entity.name}.relations`, stage: "schema", severity: "error" });
      }
    }
  }

  return errors.length > 0 ? { ok: false, value: base.value, errors } : base;
}

export function validateAppSpec(value: unknown, dataSchema: DataSchema): ValidationResult<AppSpec> {
  const base = parseWith("appSpec", appSpecSchema, value);
  if (!base.ok || !base.value) return base;

  const errors: ValidationError[] = [];
  const entityNames = new Set(dataSchema.entities.map((entity) => entity.name));
  const apiEntityNames = new Set(base.value.apiEndpoints.map((endpoint) => endpoint.boundEntity));

  for (const page of base.value.pages) {
    if (!entityNames.has(page.boundEntity)) {
      errors.push({ code: "page_unknown_entity", message: `${page.name} references missing entity ${page.boundEntity}`, path: `pages.${page.name}.boundEntity`, stage: "appSpec", severity: "error" });
    }
    if (!apiEntityNames.has(page.boundEntity)) {
      errors.push({ code: "page_missing_api", message: `${page.name} has no API endpoint for ${page.boundEntity}`, path: `pages.${page.name}`, stage: "appSpec", severity: "error" });
    }
  }

  for (const endpoint of base.value.apiEndpoints) {
    if (!entityNames.has(endpoint.boundEntity)) {
      errors.push({ code: "api_unknown_entity", message: `${endpoint.path} references missing entity ${endpoint.boundEntity}`, path: `apiEndpoints.${endpoint.path}.boundEntity`, stage: "appSpec", severity: "error" });
    }
  }

  const roles = new Set(base.value.authRules.roles);
  for (const [entityName, permissionByRole] of Object.entries(base.value.authRules.permissions)) {
    if (!entityNames.has(entityName)) {
      errors.push({ code: "auth_unknown_entity", message: `Auth references missing entity ${entityName}`, path: `authRules.permissions.${entityName}`, stage: "appSpec", severity: "error" });
    }
    for (const role of Object.keys(permissionByRole)) {
      if (!roles.has(role)) {
        errors.push({ code: "auth_unknown_role", message: `Auth permission references missing role ${role}`, path: `authRules.permissions.${entityName}.${role}`, stage: "appSpec", severity: "error" });
      }
    }
  }

  for (const hook of base.value.integrationHooks) {
    if (!entityNames.has(hook.trigger.entity)) {
      errors.push({ code: "hook_unknown_entity", message: `${hook.name} references missing entity ${hook.trigger.entity}`, path: `integrationHooks.${hook.name}.trigger.entity`, stage: "appSpec", severity: "error" });
    }
    if (!findIntegration(hook.integration)) {
      errors.push({ code: "hook_unknown_integration", message: `${hook.integration} is not registered`, path: `integrationHooks.${hook.name}.integration`, stage: "appSpec", severity: "error" });
    }
    if (!hasIntegrationAction(hook.integration, hook.action)) {
      errors.push({ code: "hook_unknown_action", message: `${hook.action} is not registered for ${hook.integration}`, path: `integrationHooks.${hook.name}.action`, stage: "appSpec", severity: "error" });
    }
  }

  for (const workflow of base.value.workflowStubs) {
    if (!entityNames.has(workflow.trigger.entity)) {
      errors.push({ code: "workflow_unknown_entity", message: `${workflow.name} references missing entity ${workflow.trigger.entity}`, path: `workflowStubs.${workflow.name}.trigger.entity`, stage: "appSpec", severity: "error" });
    }
    if (!hasIntegrationAction(workflow.integration, workflow.action)) {
      errors.push({ code: "workflow_unknown_action", message: `${workflow.action} is not registered for ${workflow.integration}`, path: `workflowStubs.${workflow.name}.action`, stage: "appSpec", severity: "error" });
    }
  }

  return errors.length > 0 ? { ok: false, value: base.value, errors } : base;
}
