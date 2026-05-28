import type { AppIntent, AppSpec, AppType, DataSchema, EntitySchema, FailureSimulationMode, FieldSchema, IntegrationHook, IntegrationId, WorkflowStub } from "./types";
import { findIntegration } from "./integrations";
import { singularize, slugify, titleCase } from "./utils";

const integrationTerms: Array<[IntegrationId, string[]]> = [
  ["slack", ["slack"]],
  ["whatsapp", ["whatsapp"]],
  ["gmail", ["gmail", "email", "google workspace"]],
  ["stripe", ["stripe", "payment", "payments", "subscription"]],
  ["jira", ["jira"]],
  ["google_sheets", ["google sheet", "sheets"]],
  ["salesforce", ["salesforce"]],
  ["hubspot", ["hubspot"]],
  ["notion", ["notion"]],
  ["webhook", ["webhook"]],
  ["github", ["github"]],
  ["zapier", ["zapier"]]
];

export function extractIntent(prompt: string): AppIntent {
  const lower = prompt.toLowerCase();
  const meaningfulWords = lower.split(/\W+/).filter((word) => word.length > 2);
  const appType: AppType = lower.includes("crm") || lower.includes("lead") || lower.includes("deal")
    ? "crm"
    : lower.includes("task") || lower.includes("project") || lower.includes("milestone")
      ? "project_management"
      : lower.includes("e-commerce") || lower.includes("ecommerce") || lower.includes("order")
        ? "ecommerce"
        : lower.includes("hr") || lower.includes("employee") || lower.includes("leave")
          ? "hr_tool"
          : lower.includes("inventory") || lower.includes("warehouse") || lower.includes("stock")
            ? "inventory"
            : lower.includes("content") || lower.includes("notion")
              ? "content_platform"
              : lower.includes("analytics")
                ? "analytics"
                : "custom";

  const entityHints: Record<AppType, string[]> = {
    crm: ["Lead", "Property", "Deal", "Agent"],
    project_management: ["Project", "Milestone", "Task", "User"],
    ecommerce: ["Product", "Order", "Customer", "Payment"],
    hr_tool: ["Employee", "LeaveRequest", "PerformanceReview", "Manager"],
    inventory: ["Product", "StockMovement", "Supplier", "Warehouse"],
    content_platform: ["Workspace", "Document", "User", "Template"],
    analytics: ["Dashboard", "Metric", "Report", "User"],
    custom: ["User", "Item", "Activity"]
  };

  const integrations = integrationTerms
    .filter(([, terms]) => terms.some((term) => lower.includes(term)))
    .map(([id]) => id);

  const assumptions: string[] = [];
  const clarificationRequired = meaningfulWords.length < 4;
  if (clarificationRequired) assumptions.push("Prompt is too broad; generation is paused with one clarifying question.");
  else if (meaningfulWords.length < 10) assumptions.push("Prompt is vague, so the pipeline creates a small multi-tenant MVP with documented assumptions.");
  if (lower.includes("smart")) {
    assumptions.push("Smart means priority suggestions, overdue detection, and concise dashboard insights.");
  }
  if (lower.includes("login") && lower.includes("marketplace")) {
    assumptions.push("Overscoped request reduced to web MVP: auth, roles, payments, analytics, and one marketplace listing workflow; native mobile and file processing are deferred.");
  }
  if (lower.includes("crm") && lower.includes("project manager")) {
    assumptions.push("Conflicting domain resolved by choosing CRM as primary and modeling project tracking as Deal tasks.");
  }

  return {
    appName: inferAppName(appType, prompt),
    appType,
    features: inferFeatures(lower, appType),
    entities: entityHints[appType],
    integrations_requested: integrations,
    assumptions,
    clarification_required: clarificationRequired,
    clarification_question: clarificationRequired ? "What is the primary user workflow this app must support first?" : undefined
  };
}

function inferAppName(appType: AppType, prompt: string) {
  const prefix = prompt.split(/[.!?]/)[0].replace(/^build\s+/i, "").trim();
  return prefix.length > 8 && prefix.length < 64 ? titleCase(prefix) : `${titleCase(appType)} App`;
}

function inferFeatures(lower: string, appType: AppType) {
  const base = ["multi-tenant records", "role-based access", "dashboard overview"];
  if (lower.includes("analytics")) base.push("analytics dashboard");
  if (lower.includes("status")) base.push("status workflow");
  if (lower.includes("due")) base.push("due date tracking");
  if (lower.includes("payment")) base.push("payment lifecycle");
  if (appType === "custom") base.push("configurable item tracking");
  return base;
}

export function generateDataSchema(intent: AppIntent): DataSchema {
  const entities = intent.entities.map<EntitySchema>((name) => {
    const fields: FieldSchema[] = [
      { name: "id", type: "string" as const, nullable: false, isRelation: false, isPrimary: true, isUnique: true },
      { name: "tenantId", type: "string" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false },
      { name: "name", type: "string" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false },
      { name: "status", type: "enum" as const, nullable: true, isRelation: false, isPrimary: false, isUnique: false },
      { name: "createdAt", type: "datetime" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false },
      { name: "updatedAt", type: "datetime" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false }
    ];
    fields.push(...domainFields(intent.appType, name));
    return { name, tableName: slugify(name), fields, relations: [] };
  });

  const user = entities.find((entity) => ["User", "Agent", "Manager", "Employee"].includes(entity.name)) ?? entities[entities.length - 1];
  for (const entity of entities) {
    if (entity.name !== user.name) {
      entity.fields.push({ name: `${slugify(user.name)}Id`, type: "string", nullable: true, isRelation: true, isPrimary: false, isUnique: false });
      entity.relations.push({ type: "belongsTo", target: user.name, foreignKey: `${slugify(user.name)}Id`, onDelete: "set_null" });
      user.relations.push({ type: "hasMany", target: entity.name, foreignKey: `${slugify(user.name)}Id`, onDelete: "set_null" });
    }
  }

  return { entities };
}

function domainFields(appType: AppType, entityName: string): FieldSchema[] {
  const lower = entityName.toLowerCase();
  if (appType === "ecommerce" && lower === "product") return [
    { name: "price", type: "number" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false },
    { name: "sku", type: "string" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: true },
    { name: "inventoryLevel", type: "number" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false }
  ];
  if (appType === "project_management" && lower === "task") return [
    { name: "dueDate", type: "date" as const, nullable: true, isRelation: false, isPrimary: false, isUnique: false },
    { name: "priority", type: "enum" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false }
  ];
  if (appType === "inventory" && lower === "product") return [
    { name: "reorderPoint", type: "number" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false },
    { name: "quantityOnHand", type: "number" as const, nullable: false, isRelation: false, isPrimary: false, isUnique: false }
  ];
  if (appType === "crm" && lower === "deal") return [
    { name: "value", type: "number" as const, nullable: true, isRelation: false, isPrimary: false, isUnique: false },
    { name: "closedAt", type: "datetime" as const, nullable: true, isRelation: false, isPrimary: false, isUnique: false }
  ];
  return [];
}

export function generateAppSpec(intent: AppIntent, dataSchema: DataSchema): AppSpec {
  const roles = ["admin", "manager", "member"];
  const permissions = Object.fromEntries(dataSchema.entities.map((entity) => [entity.name, {
    admin: { read: true, write: true, delete: true },
    manager: { read: true, write: true, delete: false },
    member: { read: true, write: entity.name === "User" ? false : true, delete: false }
  }]));

  const pages = dataSchema.entities.map((entity) => ({
    name: `${entity.name} List`,
    route: `/${slugify(entity.name)}`,
    layout: entity.name.toLowerCase().includes("dashboard") ? "dashboard" as const : "list" as const,
    boundEntity: entity.name,
    components: ["table", "form"] as Array<"table" | "form">
  }));

  const apiEndpoints = dataSchema.entities.flatMap((entity) => [
    { path: `/api/${slugify(entity.name)}`, method: "GET" as const, handlerDescription: `List ${entity.name} records by tenant`, boundEntity: entity.name, authRequired: true, rateLimited: true },
    { path: `/api/${slugify(entity.name)}`, method: "POST" as const, handlerDescription: `Create ${entity.name} record`, boundEntity: entity.name, authRequired: true, rateLimited: true }
  ]);

  const workflowStubs = intent.integrations_requested.map((integration) => buildWorkflow(integration, dataSchema));
  const integrationHooks: IntegrationHook[] = workflowStubs.map((workflow) => ({
    name: `${workflow.name} Hook`,
    integration: workflow.integration,
    trigger: workflow.trigger,
    action: workflow.action,
    payloadSchema: workflow.payload
  }));

  return { pages, apiEndpoints, authRules: { roles, permissions }, integrationHooks, workflowStubs };
}

function buildWorkflow(integration: IntegrationId, dataSchema: DataSchema): WorkflowStub {
  const preferred = dataSchema.entities.find((entity) => /deal|task|order|leave|stock|event|project/i.test(entity.name)) ?? dataSchema.entities[0];
  const action = defaultAction(integration);
  const event = /send|message|email|slack|whatsapp/.test(action) || /Deal|Task|Leave/.test(preferred.name) ? "status_changed" : "created";
  return {
    name: `${findIntegration(integration)?.displayName ?? integration} ${titleCase(singularize(preferred.name))} Workflow`,
    description: `Trigger ${integration} action ${action} when ${preferred.name} reaches the configured condition.`,
    trigger: {
      entity: preferred.name,
      event,
      condition: event === "status_changed" ? "status in ['closed','approved','overdue','low_stock']" : undefined
    },
    integration,
    action,
    payload: {
      id: `${preferred.name}.id`,
      tenantId: `${preferred.name}.tenantId`,
      title: `${preferred.name}.name`,
      status: `${preferred.name}.status`
    }
  };
}

function defaultAction(integration: IntegrationId) {
  const actionMap: Partial<Record<IntegrationId, string>> = {
    slack: "send_channel_message",
    whatsapp: "send_template_message",
    gmail: "send_email",
    stripe: "create_customer",
    jira: "create_issue",
    google_sheets: "append_row"
  };
  return actionMap[integration] ?? "stub_action";
}

export function applyFailureSimulation<T>(stage: "intent" | "schema" | "appSpec", value: T, mode: FailureSimulationMode): unknown {
  if (mode === "off") return value;
  const copy = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  if (mode === "malformed_json" && stage === "intent") return `provider-prefix ${JSON.stringify(copy)} provider-suffix`;
  if (mode === "missing_field" && stage === "schema" && Array.isArray(copy.entities)) {
    const first = copy.entities[0] as { fields?: Array<{ name: string }> };
    first.fields = first.fields?.filter((field) => field.name !== "tenantId");
    return copy;
  }
  if (mode === "broken_relation" && stage === "schema" && Array.isArray(copy.entities)) {
    const first = copy.entities[0] as { relations?: unknown[] };
    first.relations = [...(first.relations ?? []), { type: "belongsTo", target: "GhostEntity", foreignKey: "ghostId", onDelete: "set_null" }];
    return copy;
  }
  if (mode === "bad_integration" && stage === "appSpec" && Array.isArray(copy.workflowStubs)) {
    const workflows = copy.workflowStubs as Array<{ action?: string }>;
    if (workflows[0]) workflows[0].action = "not_registered";
    return copy;
  }
  return value;
}
