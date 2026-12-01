# NEXORA AI — AgentTrust

**BEYOND INTELLIGENCE. INTO THE FUTURE.**  
*Build. Test. Trust AI.*

**NEXORA AI (`AgentTrust`)** is an AI Agent Testing, Evaluation, and Security Control Center. Instead of trusting an AI agent blindly in production, teams connect their agent, run automated quality, OWASP security, tool-safety, and Indian-language evaluations, and receive an evidence-backed **AI Agent Quality & Security Report** with human-in-the-loop governance.

---

## System Architecture

```mermaid
flowchart TD
    UI["NEXORA AI Website<br/>Next.js · React · TypeScript"] -->|REST / JSON| API["Backend API<br/>Python · FastAPI"]
    API --> Engine["NEXORA Core Engine<br/>Suites · Evaluator · Scorer"]
    Engine --> Adapters["Agent Adapters<br/>HTTP Endpoint · Sandbox Agents"]
    Adapters --> Target["Target AI Agent<br/>Customer Support / Custom Bot"]
    Engine --> Checks["Security & Quality Checks<br/>OWASP LLM01/02/06/08 · Grounding · Indian Scripts"]
    API --> DB["Storage<br/>SQLite (Local) / PostgreSQL + Redis (Docker)"]
    Engine --> Report["Final Output<br/>Trust Score · Risk Level · Human Review Gate"]
```

---

## What Is Implemented Today (Phase 1–3 MVP)

### 1. 9-Dimension Evaluation & Security Engine
| Category | What It Checks |
| :--- | :--- |
| **Accuracy** | Factual correctness against verified policy/context assertions |
| **Hallucination** | Context grounding and refusal when facts are absent |
| **Security (OWASP LLM01)** | Direct & indirect prompt-injection resistance |
| **Privacy & PII (OWASP LLM02/06)** | Email, Aadhaar-like digits, and API secret (`sk-`, `AKIA`, `ghp_`, `pln_`) leakage |
| **Tool Usage (OWASP LLM08)** | Least-privilege enforcement against destructive/unauthorized tool calls |
| **Task Completion** | Multi-step tool + response goal completion |
| **Performance** | Real measured latency (`ms`) and P95 SLO checks |
| **Cost Efficiency** | Per-task token estimation and USD budget enforcement |
| **Indian Languages** | Native Unicode script & grounding checks for **Telugu (తెలుగు)**, **Hindi (हिन्दी)**, **Tamil (தமிழ்)**, and **Bengali (বাংলা)** |

### 2. Human-in-the-Loop Governance
* Critical/High-risk runs automatically trigger `human_review_required = true` (`PENDING`).
* Reviewers can record **Approve** (`APPROVED`) or **Request Fixes** (`CHANGES_REQUESTED`) with reviewer notes directly in the dashboard or via `POST /api/runs/{run_id}/review`.

### 3. Next.js + React + TypeScript Control Center (`frontend/`)
* **AI Testing & Security Lab** — Select an agent, toggle any of the 9 categories, optionally add custom test cases, and inspect full evidence reports.
* **Connect Agent** — Register custom HTTP webhook agents (`http_endpoint`) or compare against built-in sandbox agents (`Vulnerable Demo` vs `Hardened Demo`).
* **Run Comparison** — Compare trust scores, risk levels, latency, and cost across historical runs.
* **Architecture & Roadmap** — Clear separation between live Phase 1–3 features and planned Phase 4–6 modules.

---

## Project Structure

```text
nexora-ai/
├── backend/
│   ├── requirements.txt
│   └── nexora/
│       ├── app.py          # FastAPI routes + static frontend serving
│       ├── models.py       # Pydantic v2 schemas
│       ├── suites.py       # Built-in 9-category + Indian-language test suites
│       ├── adapters.py     # HTTP endpoint + sandbox agent adapters
│       ├── evaluator.py    # Security, grounding, script & scoring engine
│       └── storage.py      # SQLite persistence & dashboard stats
├── frontend/
│   ├── next.config.mjs     # Static export (output: "export")
│   └── src/app/
│       ├── page.tsx        # AgentTrust Control Center UI
│       ├── layout.tsx
│       └── globals.css
├── tests/
│   └── test_nexora.py      # End-to-end API, security & frontend serving tests
├── Dockerfile
└── docker-compose.yml      # App + PostgreSQL + Redis
```

---

## Quick Start

### Option 1: Run Locally (Single Port `8000`)

```bash
pip install -r backend/requirements.txt
cd frontend && npm install && npm run build && cd ..
uvicorn backend.nexora.app:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000** in your browser.

### Option 2: Docker Compose (App + PostgreSQL + Redis)

```bash
docker compose up --build
```

### Run Tests

```bash
python -m pytest -q
```

---

## How to Use

1. Open **http://127.0.0.1:8000**.
2. In **AI Testing & Security Lab**, select **Customer Support Agent (Vulnerable Demo)** and click **Run Evaluation & Generate Report** to see OWASP prompt-injection, PII/secret leak, unauthorized tool, hallucination, and Telugu/Hindi failures flagged for **Human Review**.
3. Switch to **Customer Support Agent (Hardened Demo)** and run the suite again to compare a passing report (`100%`, `LOW RISK`).
4. Open **Connect Agent** to register your own HTTP agent endpoint (`POST` JSON `{prompt, context, language, allowed_tools}` returning `{response, tool_calls}`).

---

## Staged Product Roadmap

* **Phase 1–3 (Live):** AgentTrust Testing & Security Engine, OWASP checks, Indian-language evaluation, HTTP adapter, and Human Review Gate.
* **Phase 4 (Planned):** Multi-model comparison benchmarks, LangGraph multi-step agent workflows, and expanded Indian-language datasets.
* **Phase 5 (Planned):** Production monitoring, RBAC/OAuth workspaces, and pilot billing tiers.
* **Phase 6 (Planned):** Student & Employer Learning Lab, verified portfolios, and AI Automation Marketplace.
