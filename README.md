## Live Demo

https://oneatlas-sigma.vercel.app/


# OneAtlas AppSpec Pipeline

Production-focused trial implementation of a multi-stage AI app generation pipeline. It converts a natural language app request into a validated AppSpec with entities, schema, pages, API endpoints, auth rules, integrations, workflow stubs, repair logs, cost tracking, and replayable SSE events.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verification

```bash
npm run typecheck
npm run lint
npm run test
npm run evaluate
npm run build
```

`npm run evaluate` writes `evaluation-results.json` with all 12 required prompts plus failure-simulation coverage.

## Architecture

- `intent`: extracts `AppIntent`, ambiguity flags, clarification question, integrations, and assumptions.
- `schema`: builds domain-aware `DataSchema` with tenant fields and bidirectional relations.
- `appSpec`: builds pages, APIs, auth rules, integration hooks, and workflow stubs.
- Validation runs after every stage using Zod plus cross-layer consistency checks.
- Repair engine supports structural JSON extraction, field repair, and consistency repair.
- Gateway routing is config-driven and records provider attempts, latency, tokens, cost, and simulated 429 fallback.
- SSE stream emits replayable stage events until job completion or failure.

## Provider Configuration

The routing table supports OpenAI, Anthropic, Groq, Gemini, Google AI, DeepSeek, OpenRouter, Mistral, and local deterministic mock mode.

Environment variables:

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GROQ_API_KEY`
- `GEMINI_API_KEY`
- `GOOGLE_AI_API_KEY`
- `DEEPSEEK_API_KEY`
- `OPENROUTER_API_KEY`
- `MISTRAL_API_KEY`
- `USE_MOCK_AI`

Default local mode is deterministic (`USE_MOCK_AI=true`) so evaluators can run the full pipeline without external keys. Live provider HTTP calls are the main remaining production integration step.

## API

- `POST /api/generate` accepts `{ prompt, simulationMode }`.
- `GET /api/generate/:jobId/stream` streams SSE events and replays existing events.
- `GET /api/generate/:jobId` returns status, outputs, repair log, provider attempts, cost, latency, and artifacts.
- `POST /api/generate/:jobId/repair` triggers manual repair for a stage.
- `GET /api/integrations` returns the integration registry.

Failure simulation modes:

- `off`
- `malformed_json`
- `missing_field`
- `broken_relation`
- `bad_integration`

## Frontend

The UI is evaluator-focused:

- stage progress
- failure simulation toggle
- observability panel
- repair logs
- AppSpec renderer
- relation graph
- integration registry
- pipeline replay
- raw/repaired output inspection

## Deployment

Vercel:

```bash
npm run build
```

Set the provider keys above in the deployment environment. For production persistence, replace the in-memory job store with Redis or Postgres so SSE replay and job status survive process restarts.

## Deliberate Cuts

- Provider clients are routed and observable, but live HTTP provider calls are not enabled by default.
- Job storage is in-memory for trial speed.
- Integration actions are metadata-complete stubs; OAuth and live third-party calls are intentionally out of scope.


## Current Limitations

* OpenAI, Anthropic, DeepSeek, and Mistral providers currently operate through deterministic mock adapters/stubs for reproducible evaluation behavior within the 72-hour implementation scope.
* Live provider execution is currently implemented for Groq, Gemini, and OpenRouter.
* OAuth flows are intentionally stubbed and not fully implemented.
* Persistence is currently in-memory and optimized for evaluation/demo execution.
* Repair strategies focus on deterministic structural, field, and consistency failures.
