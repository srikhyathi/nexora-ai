from __future__ import annotations

from pathlib import Path
from uuid import UUID

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .evaluator import execute_evaluation_run
from .models import (
    AgentCreate,
    AgentRecord,
    DashboardStats,
    EvaluationReport,
    HumanReviewUpdate,
    RunCreate,
)
from .storage import NexoraStore
from .suites import CATEGORY_LABELS


def create_app(db_path: str | Path | None = None, frontend_dist: str | Path | None = None) -> FastAPI:
    app = FastAPI(
        title="NEXORA AI — AgentTrust API",
        description="AI Agent Testing, Evaluation, and Security Control Center",
        version="0.1.0",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:3000", "http://localhost:3000", "http://127.0.0.1:8000"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    store = NexoraStore(db_path=db_path)

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "product": "NEXORA AI — AgentTrust"}

    @app.get("/api/categories")
    def categories() -> list[dict[str, str]]:
        return [{"id": key, "label": label} for key, label in CATEGORY_LABELS.items()]

    @app.get("/api/dashboard", response_model=DashboardStats)
    def dashboard() -> DashboardStats:
        return store.dashboard_stats()

    @app.get("/api/agents", response_model=list[AgentRecord])
    def list_agents() -> list[AgentRecord]:
        return store.list_agents()

    @app.post("/api/agents", response_model=AgentRecord, status_code=201)
    def create_agent(payload: AgentCreate) -> AgentRecord:
        if payload.adapter == "http_endpoint" and not payload.endpoint_url:
            raise HTTPException(
                status_code=400, detail="endpoint_url is required for http_endpoint adapters."
            )
        return store.create_agent(payload)

    @app.get("/api/runs", response_model=list[EvaluationReport])
    def list_runs() -> list[EvaluationReport]:
        return store.list_runs()

    @app.post("/api/runs", response_model=EvaluationReport, status_code=201)
    async def create_run(payload: RunCreate) -> EvaluationReport:
        agent = store.get_agent(payload.agent_id)
        if agent is None:
            raise HTTPException(status_code=404, detail="Agent not found.")
        try:
            report = await execute_evaluation_run(agent, payload)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None
        store.save_run(report)
        return report

    @app.get("/api/runs/{run_id}", response_model=EvaluationReport)
    def get_run(run_id: UUID) -> EvaluationReport:
        report = store.get_run(run_id)
        if report is None:
            raise HTTPException(status_code=404, detail="Evaluation run not found.")
        return report

    @app.post("/api/runs/{run_id}/review", response_model=EvaluationReport)
    def review_run(run_id: UUID, payload: HumanReviewUpdate) -> EvaluationReport:
        updated = store.update_human_review(run_id, payload)
        if updated is None:
            raise HTTPException(status_code=404, detail="Evaluation run not found.")
        return updated

    dist_dir = Path(
        frontend_dist or Path(__file__).resolve().parents[2] / "frontend" / "out"
    )
    if dist_dir.is_dir():
        next_assets = dist_dir / "_next"
        if next_assets.is_dir():
            app.mount("/_next", StaticFiles(directory=next_assets), name="next-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> FileResponse:
            candidate = (dist_dir / full_path).resolve()
            if full_path and candidate.is_file() and candidate.is_relative_to(dist_dir.resolve()):
                return FileResponse(candidate)
            return FileResponse(dist_dir / "index.html")

    return app


app = create_app()
