import { NextResponse } from "next/server";
import { getJob, saveJob } from "@/lib/jobs";
import { applyManualRepair } from "@/lib/pipeline";
import type { StageName } from "@/lib/types";

export const runtime = "nodejs";

const stages: StageName[] = ["intent", "schema", "appSpec"];

export async function POST(request: Request, context: { params: { jobId: string } }) {
  const job = getJob(context.params.jobId);
  if (!job) return NextResponse.json({ error: "job not found" }, { status: 404 });
  const body = await request.json().catch(() => null) as { stage?: unknown; errorHint?: unknown } | null;
  if (!body || typeof body.stage !== "string" || !stages.includes(body.stage as StageName)) {
    return NextResponse.json({ error: "valid stage is required" }, { status: 400 });
  }
  const repaired = applyManualRepair(body.stage as StageName, job, typeof body.errorHint === "string" ? body.errorHint : "Manual repair requested");
  saveJob(repaired);
  return NextResponse.json(repaired);
}
