import { NextResponse } from "next/server";
import { startJob } from "@/lib/jobs";
import type { FailureSimulationMode } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { prompt?: unknown; simulationMode?: unknown } | null;
  if (!body || typeof body.prompt !== "string" || body.prompt.trim().length === 0) {
    return NextResponse.json({ error: "prompt is required" }, { status: 400 });
  }
  const modes: FailureSimulationMode[] = ["off", "malformed_json", "missing_field", "broken_relation", "bad_integration"];
  const simulationMode = typeof body.simulationMode === "string" && modes.includes(body.simulationMode as FailureSimulationMode)
    ? body.simulationMode as FailureSimulationMode
    : "off";
  const job = startJob(body.prompt.trim(), simulationMode);
  return NextResponse.json({ jobId: job.id });
}
