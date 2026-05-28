import { generateAppSpec, generateDataSchema, extractIntent } from "../lib/mock-ai";
import { repairAppSpec, repairDataSchema, structuralRepairJson } from "../lib/repair";
import { validateAppSpec, validateDataSchema } from "../lib/validation";

const intent = extractIntent("Task manager for an engineering team. Slack message when a task is overdue.");
const schema = generateDataSchema(intent);
schema.entities[0].fields = schema.entities[0].fields.filter((field) => field.name !== "tenantId");
schema.entities[0].relations.push({ type: "belongsTo", target: "MissingEntity", foreignKey: "missingId", onDelete: "set_null" });
const schemaValidation = validateDataSchema(schema);
if (schemaValidation.ok || !schemaValidation.value) throw new Error("Expected schema validation to fail");
const repairedSchema = repairDataSchema(schemaValidation.value, schemaValidation.errors);
if (!repairedSchema.repaired || !validateDataSchema(repairedSchema.value).ok) throw new Error("Schema repair failed");

const appSpec = generateAppSpec(intent, repairedSchema.value);
appSpec.pages[0].boundEntity = "Ghost";
appSpec.workflowStubs[0].action = "not_registered";
const specValidation = validateAppSpec(appSpec, repairedSchema.value);
if (specValidation.ok || !specValidation.value) throw new Error("Expected AppSpec validation to fail");
const repairedSpec = repairAppSpec(specValidation.value, repairedSchema.value, specValidation.errors);
if (!repairedSpec.repaired || !validateAppSpec(repairedSpec.value, repairedSchema.value).ok) throw new Error("AppSpec repair failed");

const structural = structuralRepairJson("prefix {\"ok\":true} suffix", "intent");
if (!structural.value || structural.log.outcome !== "repaired") throw new Error("Structural repair failed");

console.log("repair tests passed");
