import type { IntegrationId } from "./types";

export type IntegrationAction = {
  id: string;
  description: string;
  inputSchema: Record<string, string>;
  outputSchema: Record<string, string>;
  implemented: boolean;
};

export type IntegrationRegistration = {
  id: IntegrationId;
  displayName: string;
  authType: "oauth2" | "api_key" | "webhook_secret" | "none";
  triggers: Array<{ event: "created" | "updated" | "deleted" | "status_changed"; description: string }>;
  actions: IntegrationAction[];
};

const commonOutput = { requestId: "string", status: "queued | sent | failed" };

export const integrationRegistry: IntegrationRegistration[] = [
  {
    id: "slack",
    displayName: "Slack",
    authType: "oauth2",
    triggers: [{ event: "created", description: "Record created" }, { event: "status_changed", description: "Status changed" }],
    actions: [
      { id: "send_channel_message", description: "Send a message to a Slack channel", inputSchema: { channel: "string", text: "string" }, outputSchema: commonOutput, implemented: true },
      { id: "send_dm", description: "Send a direct message", inputSchema: { userId: "string", text: "string" }, outputSchema: commonOutput, implemented: true },
      { id: "post_formatted_block", description: "Post Block Kit JSON", inputSchema: { channel: "string", blocks: "json" }, outputSchema: commonOutput, implemented: true }
    ]
  },
  {
    id: "whatsapp",
    displayName: "WhatsApp via Twilio",
    authType: "api_key",
    triggers: [{ event: "created", description: "User action" }, { event: "status_changed", description: "Status changed" }],
    actions: [
      { id: "send_template_message", description: "Send approved WhatsApp template", inputSchema: { to: "string", templateId: "string", variables: "json" }, outputSchema: commonOutput, implemented: true },
      { id: "send_notification", description: "Send WhatsApp notification", inputSchema: { to: "string", body: "string" }, outputSchema: commonOutput, implemented: true }
    ]
  },
  {
    id: "gmail",
    displayName: "Gmail / Google Workspace",
    authType: "oauth2",
    triggers: [{ event: "created", description: "Record event" }, { event: "updated", description: "Record updated" }],
    actions: [
      { id: "send_email", description: "Send email", inputSchema: { to: "string", subject: "string", body: "string" }, outputSchema: commonOutput, implemented: true },
      { id: "create_calendar_event", description: "Create calendar event", inputSchema: { title: "string", startsAt: "datetime", attendees: "string[]" }, outputSchema: commonOutput, implemented: true }
    ]
  },
  {
    id: "stripe",
    displayName: "Stripe",
    authType: "api_key",
    triggers: [{ event: "created", description: "Payment event" }, { event: "updated", description: "Subscription change" }],
    actions: [
      { id: "create_customer", description: "Create customer", inputSchema: { email: "string", name: "string" }, outputSchema: { customerId: "string" }, implemented: true },
      { id: "manage_subscription", description: "Create or update subscription", inputSchema: { customerId: "string", priceId: "string" }, outputSchema: commonOutput, implemented: true }
    ]
  },
  {
    id: "jira",
    displayName: "Jira",
    authType: "oauth2",
    triggers: [{ event: "created", description: "Task event" }, { event: "updated", description: "Task updated" }],
    actions: [
      { id: "create_issue", description: "Create Jira issue", inputSchema: { projectKey: "string", summary: "string", description: "string" }, outputSchema: { issueKey: "string" }, implemented: true },
      { id: "update_status", description: "Update Jira issue status", inputSchema: { issueKey: "string", status: "string" }, outputSchema: commonOutput, implemented: true }
    ]
  },
  {
    id: "google_sheets",
    displayName: "Google Sheets",
    authType: "oauth2",
    triggers: [{ event: "updated", description: "Data export event" }],
    actions: [
      { id: "append_row", description: "Append a row", inputSchema: { spreadsheetId: "string", sheetName: "string", row: "json" }, outputSchema: commonOutput, implemented: true },
      { id: "update_cell", description: "Update a cell", inputSchema: { spreadsheetId: "string", range: "string", value: "string" }, outputSchema: commonOutput, implemented: true }
    ]
  },
  ...(["salesforce", "hubspot", "notion", "airtable", "twilio_sms", "webhook", "github", "zapier"] as IntegrationId[]).map((id) => ({
    id,
    displayName: id.split("_").map((part) => part[0].toUpperCase() + part.slice(1)).join(" "),
    authType: id === "webhook" || id === "zapier" ? "webhook_secret" as const : "oauth2" as const,
    triggers: [{ event: "created" as const, description: "Registered stub trigger" }, { event: "updated" as const, description: "Registered stub update trigger" }],
    actions: [{ id: "stub_action", description: "Interface stub; live API call not implemented", inputSchema: { payload: "json" }, outputSchema: commonOutput, implemented: false }]
  }))
];

export function findIntegration(id: IntegrationId) {
  return integrationRegistry.find((item) => item.id === id);
}

export function hasIntegrationAction(id: IntegrationId, action: string) {
  return Boolean(findIntegration(id)?.actions.some((item) => item.id === action));
}
