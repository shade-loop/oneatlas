import { z } from "zod";

export const appTypeSchema = z.enum([
  "crm",
  "project_management",
  "ecommerce",
  "hr_tool",
  "inventory",
  "content_platform",
  "analytics",
  "custom"
]);

export const integrationIdSchema = z.enum([
  "slack",
  "salesforce",
  "hubspot",
  "whatsapp",
  "gmail",
  "notion",
  "airtable",
  "stripe",
  "twilio_sms",
  "webhook",
  "google_sheets",
  "jira",
  "github",
  "zapier"
]);

export const appIntentSchema = z.object({
  appName: z.string().min(1),
  appType: appTypeSchema,
  features: z.array(z.string()).min(1),
  entities: z.array(z.string()).min(1),
  integrations_requested: z.array(integrationIdSchema),
  assumptions: z.array(z.string()),
  clarification_required: z.boolean().optional(),
  clarification_question: z.string().optional()
});

export const fieldTypeSchema = z.enum(["string", "number", "boolean", "date", "datetime", "enum", "json"]);

export const fieldSchema = z.object({
  name: z.string().min(1),
  type: fieldTypeSchema,
  nullable: z.boolean(),
  isRelation: z.boolean(),
  isPrimary: z.boolean(),
  isUnique: z.boolean()
});

export const relationSchema = z.object({
  type: z.enum(["hasMany", "belongsTo", "hasOne"]),
  target: z.string().min(1),
  foreignKey: z.string().min(1),
  onDelete: z.enum(["cascade", "restrict", "set_null"])
});

export const entitySchema = z.object({
  name: z.string().min(1),
  tableName: z.string().regex(/^[a-z][a-z0-9_]*$/),
  fields: z.array(fieldSchema).min(1),
  relations: z.array(relationSchema)
});

export const dataSchemaSchema = z.object({
  entities: z.array(entitySchema).min(1)
});

export const pageSchema = z.object({
  name: z.string().min(1),
  route: z.string().startsWith("/"),
  layout: z.enum(["list", "detail", "dashboard", "settings"]),
  boundEntity: z.string().min(1),
  components: z.array(z.enum(["table", "form", "chart", "card"])).min(1)
});

export const apiEndpointSchema = z.object({
  path: z.string().startsWith("/"),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
  handlerDescription: z.string().min(1),
  boundEntity: z.string().min(1),
  authRequired: z.boolean(),
  rateLimited: z.boolean()
});

export const authRuleSchema = z.object({
  roles: z.array(z.string()).min(1),
  permissions: z.record(z.record(z.object({
    read: z.boolean(),
    write: z.boolean(),
    delete: z.boolean()
  })))
});

export const integrationHookSchema = z.object({
  name: z.string().min(1),
  integration: integrationIdSchema,
  trigger: z.object({
    entity: z.string().min(1),
    event: z.enum(["created", "updated", "deleted", "status_changed"]),
    condition: z.string().optional()
  }),
  action: z.string().min(1),
  payloadSchema: z.record(z.string())
});

export const workflowStubSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  trigger: z.object({
    entity: z.string().min(1),
    event: z.enum(["created", "updated", "deleted", "status_changed"]),
    condition: z.string().optional()
  }),
  integration: integrationIdSchema,
  action: z.string().min(1),
  payload: z.record(z.string())
});

export const appSpecSchema = z.object({
  pages: z.array(pageSchema).min(1),
  apiEndpoints: z.array(apiEndpointSchema).min(1),
  authRules: authRuleSchema,
  integrationHooks: z.array(integrationHookSchema),
  workflowStubs: z.array(workflowStubSchema)
});

export type AppIntent = z.infer<typeof appIntentSchema>;
export type AppType = z.infer<typeof appTypeSchema>;
export type IntegrationId = z.infer<typeof integrationIdSchema>;
export type FieldSchema = z.infer<typeof fieldSchema>;
export type EntitySchema = z.infer<typeof entitySchema>;
export type DataSchema = z.infer<typeof dataSchemaSchema>;
export type AppSpec = z.infer<typeof appSpecSchema>;
export type WorkflowStub = z.infer<typeof workflowStubSchema>;
export type IntegrationHook = z.infer<typeof integrationHookSchema>;

export type StageName = "intent" | "schema" | "appSpec";

export type FailureSimulationMode = "off" | "malformed_json" | "missing_field" | "broken_relation" | "bad_integration";

export type ValidationError = {
  code: string;
  message: string;
  path: string;
  stage: StageName;
  severity: "error" | "warning";
};

export type ValidationResult<T> = {
  ok: boolean;
  value?: T;
  errors: ValidationError[];
};

export type RepairStrategy = "structural" | "field" | "consistency";

export type RepairLogEntry = {
  stage: StageName;
  strategy: RepairStrategy;
  errorInput: ValidationError[];
  outcome: "repaired" | "escalated" | "failed";
  notes: string;
  before?: unknown;
  after?: unknown;
  timestamp: string;
};

export type CostBreakdown = {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  estimatedUsd: number;
};

export type ProviderAttempt = {
  stage: StageName;
  provider: string;
  model: string;
  status: "success" | "fallback" | "failed";
  statusCode?: number;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedUsd: number;
  reason?: string;
  timestamp: string;
};

export type StageArtifact = {
  raw?: unknown;
  repaired?: unknown;
  final?: unknown;
  validationErrors: ValidationError[];
};

export type StageEvent = {
  type: "stage_start" | "stage_complete" | "stage_failed" | "generation_complete";
  stage: StageName | "complete";
  timestamp: string;
  latencyMs?: number;
  partialOutput?: unknown;
  error?: ValidationError[];
  repairLog?: RepairLogEntry[];
};

export type JobStatus = "queued" | "running" | "complete" | "failed";

export type GenerationJob = {
  id: string;
  prompt: string;
  simulationMode: FailureSimulationMode;
  status: JobStatus;
  events: StageEvent[];
  repairLog: RepairLogEntry[];
  costBreakdown: CostBreakdown[];
  providerAttempts: ProviderAttempt[];
  artifacts: Partial<Record<StageName, StageArtifact>>;
  latencyByStage: Partial<Record<StageName, number>>;
  intent?: AppIntent;
  dataSchema?: DataSchema;
  appSpec?: AppSpec;
  error?: ValidationError[];
  createdAt: string;
  updatedAt: string;
};
