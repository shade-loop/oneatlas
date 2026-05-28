import type { GenerationJob } from "./types";
import type { FailureSimulationMode } from "./types";
import { createJob, runPipeline } from "./pipeline";

const globalJobs = globalThis as typeof globalThis & {
  __oneatlasJobs?: Map<string, GenerationJob>;
};

const jobs = globalJobs.__oneatlasJobs ?? new Map<string, GenerationJob>();
globalJobs.__oneatlasJobs = jobs;

export function getJob(id: string) {
  return jobs.get(id);
}

export function allJobs() {
  return [...jobs.values()];
}

export function startJob(prompt: string, simulationMode: FailureSimulationMode = "off") {
  const job = createJob(prompt, simulationMode);
  jobs.set(job.id, job);
  void runPipeline(job);
  return job;
}

export function saveJob(job: GenerationJob) {
  jobs.set(job.id, job);
}
