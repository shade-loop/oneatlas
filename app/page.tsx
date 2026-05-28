"use client";

import { Activity, AlertTriangle, Boxes, CheckCircle2, Clock3, Database, FileJson, GitBranch, Network, Play, PlugZap, RefreshCw, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { AppSpec, DataSchema, FailureSimulationMode, GenerationJob, StageEvent } from "@/lib/types";
import type { IntegrationRegistration } from "@/lib/integrations";

const defaultPrompt = "Build a CRM for a real estate agency. Agents manage leads, properties, and deals. Admin sees analytics. WhatsApp notifications when a deal closes.";

export default function Home() {
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<GenerationJob | null>(null);
  const [events, setEvents] = useState<StageEvent[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationRegistration[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [simulationMode, setSimulationMode] = useState<FailureSimulationMode>("off");

  useEffect(() => {
    void fetch("/api/integrations")
      .then((response) => response.json())
      .then((payload: { integrations: IntegrationRegistration[] }) => setIntegrations(payload.integrations));
  }, []);

  useEffect(() => {
    if (!jobId) return;
    const source = new EventSource(`/api/generate/${jobId}/stream`);
    const onEvent = (message: MessageEvent<string>) => {
      const event = JSON.parse(message.data) as StageEvent;
      setEvents((current) => [...current, event]);
      if (event.type === "generation_complete" || event.type === "stage_failed") {
        void fetch(`/api/generate/${jobId}`).then((response) => response.json()).then((payload: GenerationJob) => setJob(payload));
      }
    };
    source.addEventListener("stage_start", onEvent);
    source.addEventListener("stage_complete", onEvent);
    source.addEventListener("stage_failed", onEvent);
    source.addEventListener("generation_complete", onEvent);
    return () => source.close();
  }, [jobId]);

  const stageRows = useMemo(() => {
    return ["intent", "schema", "appSpec"].map((stage) => {
      const matching = [...events].reverse().find((event) => event.stage === stage);
      return {
        stage,
        status: matching?.type === "stage_complete" ? "complete" : matching?.type === "stage_failed" ? "failed" : matching?.type === "stage_start" ? "running" : "queued",
        latency: matching?.latencyMs
      };
    });
  }, [events]);

  async function submit() {
    setSubmitting(true);
    setJob(null);
    setEvents([]);
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, simulationMode })
    });
    const payload = await response.json() as { jobId: string };
    setJobId(payload.jobId);
    setSubmitting(false);
  }

  return (
    <main className="console-grid min-h-screen">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-6">
        <header className="relative flex flex-col justify-between gap-4 border-b border-cyan-300/15 pb-5 lg:flex-row lg:items-end">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-xs font-medium text-cyan-100 shadow-sm shadow-cyan-950/40">
              <Sparkles size={14} />
              OneAtlas trial build
            </div>
            <h1 className="text-2xl font-semibold tracking-normal text-slate-50 md:text-3xl">AppSpec Generation Pipeline</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              Typed generation, validation, repair logs, provider routing, and integration-aware workflow stubs in one local console.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <Metric label="Stages" value="3" />
            <Metric label="Registry" value={`${integrations.length || 14}`} />
            <Metric label="Eval" value="12/12" />
          </div>
        </header>

        <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wide text-cyan-100/80">Prompt</h2>
                <p className="mt-1 text-sm text-slate-400">Describe the application and integrations to generate.</p>
              </div>
              <button
                onClick={submit}
                disabled={submitting}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-cyan-300/30 bg-cyan-300 px-4 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-950/30 transition hover:bg-cyan-200 disabled:opacity-60"
                title="Run generation"
              >
                {submitting ? <RefreshCw size={16} /> : <Play size={16} />}
                Generate
              </button>
            </div>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              className="h-40 w-full resize-none rounded-md border border-slate-700 bg-slate-900/90 p-4 text-sm leading-6 text-slate-100 outline-none ring-0 transition placeholder:text-slate-500 focus:border-cyan-300/70 focus:bg-slate-950 focus:shadow-[0_0_0_3px_rgba(45,212,191,0.16)]"
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-400" htmlFor="simulation-mode">Failure simulation</label>
              <select
                id="simulation-mode"
                value={simulationMode}
                onChange={(event) => setSimulationMode(event.target.value as FailureSimulationMode)}
                className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-300/70"
              >
                <option value="off">Off</option>
                <option value="malformed_json">Malformed JSON</option>
                <option value="missing_field">Missing tenant field</option>
                <option value="broken_relation">Broken relation</option>
                <option value="bad_integration">Bad integration + fallback</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-cyan-100/80">Stage Progress</h2>
              <span className="rounded-full border border-cyan-300/15 bg-cyan-300/10 px-2.5 py-1 text-xs font-medium text-cyan-100">{job?.status ?? "idle"}</span>
            </div>
            <div className="space-y-3">
              {stageRows.map((row, index) => (
                <div key={row.stage} className="relative flex items-center gap-3 rounded-md border border-slate-800 bg-slate-900/80 p-3 transition hover:border-cyan-300/25">
                  {index < stageRows.length - 1 ? <div className="absolute left-[22px] top-10 h-4 w-px bg-slate-700" /> : null}
                  <StatusIcon status={row.status} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold capitalize text-slate-100">{row.stage}</span>
                      <StatusPill status={row.status} />
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock3 size={13} />
                      {row.latency ? `${row.latency}ms latency` : "Waiting for event"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
          <OutputPanel schema={job?.dataSchema} spec={job?.appSpec} />
          <div className="space-y-4">
            <ObservabilityPanel job={job} />
            <ErrorPanel job={job} events={events} />
            <IntegrationPanel integrations={integrations} />
          </div>
        </section>
        <section className="grid gap-4 xl:grid-cols-2">
          <RelationGraph schema={job?.dataSchema} />
          <PipelineReplay job={job} events={events} />
        </section>
        <RawInspection job={job} />
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-20 rounded-md border border-cyan-300/15 bg-slate-950/75 px-4 py-3 shadow-lg shadow-black/20 backdrop-blur">
      <div className="text-lg font-semibold text-cyan-100">{value}</div>
      <div className="mt-0.5 text-slate-500">{label}</div>
    </div>
  );
}

function StatusIcon({ status }: { status: string }) {
  if (status === "complete") return <CheckCircle2 className="shrink-0 text-cyan-300" size={20} />;
  if (status === "failed") return <AlertTriangle className="shrink-0 text-red-400" size={20} />;
  if (status === "running") return <RefreshCw className="shrink-0 text-amber-300" size={20} />;
  return <Clock3 className="shrink-0 text-slate-500" size={20} />;
}

function StatusPill({ status }: { status: string }) {
  const tone = status === "complete"
    ? "border-cyan-300/20 bg-cyan-300/10 text-cyan-100"
    : status === "failed"
      ? "border-red-300/20 bg-red-500/10 text-red-200"
      : status === "running"
        ? "border-amber-300/20 bg-amber-400/10 text-amber-200"
        : "border-slate-700 bg-slate-950 text-slate-400";
  return <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}>{status}</span>;
}

function OutputPanel({ schema, spec }: { schema?: DataSchema; spec?: AppSpec }) {
  return (
    <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
      <PanelTitle icon={<Database size={17} />} title="AppSpec Output" />
      {!schema || !spec ? <EmptyState /> : (
        <div className="space-y-5">
          <div>
            <SectionTitle icon={<Boxes size={16} />} title="Entities" />
            <div className="grid gap-2 md:grid-cols-2">
              {schema.entities.map((entity) => (
                <div key={entity.name} className="rounded-md border border-slate-800 bg-slate-900/80 p-3 transition hover:border-cyan-300/25">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-semibold text-slate-50">{entity.name}</div>
                    <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-xs text-slate-400">{entity.fields.length} fields</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    {entity.fields.map((field) => (
                      <span key={field.name} className="rounded border border-slate-700 bg-slate-950/80 px-2 py-1 text-slate-300">{field.name}: {field.type}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <Table icon={<GitBranch size={16} />} title="Pages" headers={["Name", "Route", "Entity", "Components"]} rows={spec.pages.map((page) => [page.name, page.route, page.boundEntity, page.components.join(", ")])} />
          <Table icon={<ShieldCheck size={16} />} title="API Endpoints" headers={["Method", "Path", "Entity", "Auth"]} rows={spec.apiEndpoints.map((api) => [api.method, api.path, api.boundEntity, api.authRequired ? "yes" : "no"])} />
          <Table icon={<Workflow size={16} />} title="Workflows" headers={["Name", "Integration", "Action", "Trigger"]} rows={spec.workflowStubs.map((workflow) => [workflow.name, workflow.integration, workflow.action, `${workflow.trigger.entity}.${workflow.trigger.event}`])} />
        </div>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex min-h-[420px] items-center justify-center rounded-md border border-dashed border-slate-700 bg-slate-900/60">
      <div className="max-w-sm px-6 text-center">
        <Database className="mx-auto mb-3 text-cyan-300/70" size={30} />
        <p className="text-sm font-medium text-slate-200">No AppSpec generated yet</p>
        <p className="mt-1 text-sm leading-6 text-slate-500">Run a prompt to render entities, pages, APIs, hooks, and workflow stubs.</p>
      </div>
    </div>
  );
}

function PanelTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-cyan-100/80">
      <span className="text-cyan-300">{icon}</span>
      {title}
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-100">
      <span className="text-cyan-300">{icon}</span>
      {title}
    </h3>
  );
}

function Table({ icon, title, headers, rows }: { icon: React.ReactNode; title: string; headers: string[]; rows: string[][] }) {
  return (
    <div>
      <SectionTitle icon={icon} title={title} />
      <div className="overflow-x-auto rounded-md border border-slate-800">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead className="bg-slate-900 text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>{headers.map((header) => <th key={header} className="border-b border-slate-800 px-3 py-2.5">{header}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-800 bg-slate-950/50">{rows.map((row, index) => <tr key={`${title}-${index}`} className="hover:bg-cyan-300/5">{row.map((cell, cellIndex) => <td key={`${title}-${index}-${cellIndex}`} className="px-3 py-2.5 align-top text-slate-300">{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function ErrorPanel({ job, events }: { job: GenerationJob | null; events: StageEvent[] }) {
  const failed = events.find((event) => event.type === "stage_failed");
  return (
    <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
      <PanelTitle icon={<AlertTriangle size={17} />} title="Errors & Repairs" />
      {!failed && (!job?.repairLog || job.repairLog.length === 0) ? <div className="rounded-md border border-cyan-300/15 bg-cyan-300/10 px-3 py-3 text-sm text-cyan-100">No validation failures or repairs yet.</div> : null}
      {failed?.error?.map((error) => <p key={`${error.code}-${error.path}`} className="mb-2 rounded-md border border-red-300/20 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error.code}: {error.message}</p>)}
      {job?.repairLog.map((entry, index) => (
        <div key={`${entry.timestamp}-${index}`} className="mb-2 rounded-md border border-slate-800 bg-slate-900/80 p-3 text-sm">
          <div className="font-semibold text-slate-100">{entry.stage} / {entry.strategy} / {entry.outcome}</div>
          <div className="text-slate-400">{entry.notes}</div>
        </div>
      ))}
      {job?.costBreakdown.length ? <div className="mt-3 text-xs text-slate-500">Estimated cost: ${job.costBreakdown.reduce((sum, item) => sum + item.estimatedUsd, 0).toFixed(6)}</div> : null}
    </div>
  );
}

function ObservabilityPanel({ job }: { job: GenerationJob | null }) {
  const totalCost = job?.costBreakdown.reduce((sum, item) => sum + item.estimatedUsd, 0) ?? 0;
  const totalTokens = job?.costBreakdown.reduce((sum, item) => sum + item.inputTokens + item.outputTokens, 0) ?? 0;
  const totalLatency = Object.values(job?.latencyByStage ?? {}).reduce((sum, item) => sum + item, 0);
  return (
    <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
      <PanelTitle icon={<Activity size={17} />} title="Observability" />
      <div className="grid grid-cols-3 gap-2 text-xs">
        <Metric label="Latency" value={`${totalLatency}ms`} />
        <Metric label="Tokens" value={`${totalTokens}`} />
        <Metric label="Cost" value={`$${totalCost.toFixed(4)}`} />
      </div>
      <div className="mt-3 space-y-2">
        {(job?.providerAttempts ?? []).map((attempt, index) => (
          <div key={`${attempt.stage}-${attempt.provider}-${index}`} className="rounded-md border border-slate-800 bg-slate-900/70 p-2 text-xs text-slate-300">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-100">{attempt.stage}: {attempt.provider} / {attempt.model}</span>
              <StatusPill status={attempt.status === "success" ? "complete" : attempt.status} />
            </div>
            <div className="mt-1 text-slate-500">{attempt.statusCode ?? "n/a"} / {attempt.latencyMs}ms / {attempt.inputTokens + attempt.outputTokens} tokens / ${attempt.estimatedUsd.toFixed(6)}</div>
            {attempt.reason ? <div className="mt-1 text-amber-200">{attempt.reason}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function RelationGraph({ schema }: { schema?: DataSchema }) {
  const rows = schema?.entities.flatMap((entity) => entity.relations.map((relation) => ({
    from: entity.name,
    type: relation.type,
    to: relation.target,
    key: relation.foreignKey
  }))) ?? [];
  return (
    <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
      <PanelTitle icon={<Network size={17} />} title="Relation Graph" />
      {rows.length === 0 ? <p className="text-sm text-slate-500">Run generation to inspect entity relations.</p> : (
        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={`${row.from}-${row.to}-${index}`} className="flex flex-wrap items-center gap-2 rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2 text-sm">
              <span className="font-semibold text-slate-100">{row.from}</span>
              <span className="rounded-full border border-cyan-300/15 bg-cyan-300/10 px-2 py-0.5 text-xs text-cyan-100">{row.type}</span>
              <span className="text-slate-500">to</span>
              <span className="font-semibold text-slate-100">{row.to}</span>
              <span className="text-xs text-slate-500">via {row.key}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PipelineReplay({ job, events }: { job: GenerationJob | null; events: StageEvent[] }) {
  const replayEvents = job?.events.length ? job.events : events;
  return (
    <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
      <PanelTitle icon={<Clock3 size={17} />} title="Pipeline Replay" />
      {replayEvents.length === 0 ? <p className="text-sm text-slate-500">SSE events will appear here as the pipeline runs.</p> : (
        <div className="space-y-2">
          {replayEvents.map((event, index) => (
            <div key={`${event.timestamp}-${index}`} className="rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-slate-100">{event.type}</span>
                <span className="text-xs text-slate-500">{event.stage}</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">{new Date(event.timestamp).toLocaleTimeString()} {event.latencyMs ? `/ ${event.latencyMs}ms` : ""}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RawInspection({ job }: { job: GenerationJob | null }) {
  return (
    <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
      <PanelTitle icon={<FileJson size={17} />} title="Raw / Repaired Output Inspection" />
      {!job ? <p className="text-sm text-slate-500">Run a prompt to inspect stage artifacts.</p> : (
        <div className="grid gap-3 lg:grid-cols-3">
          {(["intent", "schema", "appSpec"] as const).map((stage) => (
            <details key={stage} className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-slate-100">{stage}</summary>
              <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-3 text-xs leading-5 text-slate-300">{JSON.stringify(job.artifacts[stage] ?? {}, null, 2)}</pre>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

function IntegrationPanel({ integrations }: { integrations: IntegrationRegistration[] }) {
  return (
    <div className="rounded-lg border border-cyan-300/15 bg-slate-950/80 p-4 shadow-2xl shadow-black/30 backdrop-blur">
      <PanelTitle icon={<PlugZap size={17} />} title="Integration Registry" />
      <div className="max-h-[420px] space-y-2 overflow-auto pr-1">
        {integrations.map((integration) => (
          <div key={integration.id} className="rounded-md border border-slate-800 bg-slate-900/80 p-3 transition hover:border-cyan-300/25">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-100">{integration.displayName}</span>
              <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-xs text-slate-400">{integration.authType}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
              {integration.actions.map((action) => (
                <span key={action.id} className={`rounded border px-2 py-1 ${action.implemented ? "border-cyan-300/15 bg-slate-950 text-slate-300" : "border-amber-300/20 bg-amber-400/10 text-amber-200"}`}>
                  {action.id}{action.implemented ? "" : " (stub)"}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
