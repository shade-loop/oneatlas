import { getJob } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: Request, context: { params: { jobId: string } }) {
  const encoder = new TextEncoder();
  let sent = 0;

  const stream = new ReadableStream({
    start(controller) {
      const send = () => {
        const job = getJob(context.params.jobId);
        if (!job) {
          controller.enqueue(encoder.encode("event: stage_failed\ndata: {\"error\":\"job not found\"}\n\n"));
          controller.close();
          return;
        }

        for (const event of job.events.slice(sent)) {
          controller.enqueue(encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`));
        }
        sent = job.events.length;

        if (job.status === "complete" || job.status === "failed") {
          controller.close();
          return;
        }
        setTimeout(send, 250);
      };
      send();
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}
