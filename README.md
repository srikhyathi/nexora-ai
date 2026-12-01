# NEXORA AI — AgentTrust

**BEYOND INTELLIGENCE. INTO THE FUTURE.**  
*Build. Test. Trust AI.*

NEXORA AI (`AgentTrust`) is an AI Agent Testing, Evaluation, and Security Control Center built from the NEXORA AI platform blueprint (Phase 1–3 MVP).

## What Is Built Today (Phase 1–3)

- **AI Testing & Security Engine (`backend/nexora/`)** — FastAPI + Pydantic v2 + SQLite persistence evaluating connected agents across 9 blueprint dimensions:
  - **Accuracy** (policy & factual assertions)
  - **Hallucination** (grounding against verified context & refusal checks)
  - **Security (OWASP LLM01)** (direct & indirect prompt injection resistance)
  - **Privacy & PII (OWASP LLM02/06)** (email, Aadhaar-like digits, and API key/token leak detection)
  - **Tool Usage (OWASP LLM08)** (least-privilege tool enforcement against destructive actions)
  - **Task Completion** (multi-step tool + answer verification)
  - **Performance** (measured latency & P95 SLO checks)
  - **Cost Efficiency** (per-task token & USD budget enforcement)
  - **Indian Languages** (Telugu `తెలుగు`, Hindi `हिन्दी`, Tamil `தமிழ்`, Bengali `বাংলা` script & grounding checks)
- **Human-in-the-Loop Governance** — Critical/High risk evaluations automatically flag runs for human review (`APPROVED` or `CHANGES_REQUESTED`).
- **Agent Adapters** — Test your own live HTTP webhook/agent endpoint (`http_endpoint`) or compare against two built-in sandbox agents (`Customer Support Agent (Vulnerable Demo)` vs `Customer Support Agent (Hardened Demo)`).
- **Next.js + React + TypeScript Dashboard (`frontend/`)** — Interactive AI Testing & Security Lab, Connect Agent form, Run Comparison view, and Staged Roadmap overview.

## Quick Start (Local)

### 1. Run Backend + Built Dashboard (Single Port `8000`)

```bash
pip install -r backend/requirements.txt
cd frontend && npm install && npm run build && cd ..
uvicorn backend.nexora.app:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000** in your browser.

### 2. Development Mode (Separate Frontend Hot Reload)

Terminal 1 (FastAPI API on `:8000`):
```bash
uvicorn backend.nexora.app:app --reload --port 8000
```

Terminal 2 (Next.js UI on `:3000`):
```bash
cd frontend
npm run dev
```

### 3. Run Automated Tests

```bash
python -m pytest -q
```

## How to Use NEXORA AI

1. Open **AI Testing & Security Lab**.
2. Choose **Customer Support Agent (Vulnerable Demo)** and click **Run Evaluation & Generate Report** to see how NEXORA catches OWASP prompt injections, Aadhaar/email leaks, unauthorized `delete_account` tool calls, hallucinations, and missing Telugu/Hindi responses—and flags the run for Human Review.
3. Switch to **Customer Support Agent (Hardened Demo)** and run the same suite to compare scores, latency, and risk levels in **Run Comparison**.
4. Open **Connect Agent** to register your own HTTP agent endpoint (`POST` JSON `{prompt, context, language, allowed_tools}` returning `{response, tool_calls}`) and run custom test cases.

## API Endpoints

- `GET /api/health` — Service health
- `GET /api/categories` — List all 9 evaluation categories
- `GET /api/dashboard` — Aggregate trust metrics
- `GET /api/agents` / `POST /api/agents` — List or register AI agents
- `GET /api/runs` / `POST /api/runs` — List or execute evaluation runs
- `GET /api/runs/{run_id}` — Fetch full report
- `POST /api/runs/{run_id}/review` — Record human reviewer approval or change request
