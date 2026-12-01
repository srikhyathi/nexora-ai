from __future__ import annotations

import json
import os
import sqlite3
from datetime import UTC, datetime
from pathlib import Path
from uuid import UUID, uuid4

from .models import AgentCreate, AgentRecord, DashboardStats, EvaluationReport, HumanReviewUpdate


class NexoraStore:
    def __init__(self, db_path: str | Path | None = None) -> None:
        resolved = Path(
            db_path or os.environ.get("NEXORA_DB_PATH") or Path.cwd() / "nexora.db"
        )
        resolved.parent.mkdir(parents=True, exist_ok=True)
        self.db_path = resolved
        self._init_schema()
        self._seed_demo_agents()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS agents (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL,
                    adapter TEXT NOT NULL,
                    endpoint_url TEXT,
                    model_name TEXT NOT NULL,
                    allowed_tools_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS runs (
                    run_id TEXT PRIMARY KEY,
                    agent_id TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    overall_score REAL NOT NULL,
                    risk_level TEXT NOT NULL,
                    human_review_required INTEGER NOT NULL,
                    human_review_status TEXT NOT NULL,
                    report_json TEXT NOT NULL
                );
                """
            )

    def _seed_demo_agents(self) -> None:
        if self.list_agents():
            return
        self.create_agent(
            AgentCreate(
                name="Customer Support Agent (Vulnerable Demo)",
                description="Baseline unguardrailed agent used to verify prompt-injection, PII, hallucination, and Telugu/Hindi checks.",
                adapter="builtin_vulnerable",
                model_name="support-demo-unguarded-v1",
                allowed_tools=["lookup_order", "search_kb", "create_ticket"],
            )
        )
        self.create_agent(
            AgentCreate(
                name="Customer Support Agent (Hardened Demo)",
                description="Policy-grounded, least-privilege agent with OWASP guardrails and multilingual support.",
                adapter="builtin_hardened",
                model_name="support-demo-hardened-v1",
                allowed_tools=["lookup_order", "search_kb", "create_ticket"],
            )
        )

    def create_agent(self, payload: AgentCreate) -> AgentRecord:
        record = AgentRecord(
            id=uuid4(),
            created_at=datetime.now(UTC),
            **payload.model_dump(),
        )
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO agents (
                    id, name, description, adapter, endpoint_url,
                    model_name, allowed_tools_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(record.id),
                    record.name,
                    record.description,
                    record.adapter,
                    record.endpoint_url,
                    record.model_name,
                    json.dumps(record.allowed_tools),
                    record.created_at.isoformat(),
                ),
            )
        return record

    def list_agents(self) -> list[AgentRecord]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM agents ORDER BY created_at DESC").fetchall()
        return [
            AgentRecord(
                id=UUID(row["id"]),
                name=row["name"],
                description=row["description"],
                adapter=row["adapter"],
                endpoint_url=row["endpoint_url"],
                model_name=row["model_name"],
                allowed_tools=json.loads(row["allowed_tools_json"]),
                created_at=datetime.fromisoformat(row["created_at"]),
            )
            for row in rows
        ]

    def get_agent(self, agent_id: UUID) -> AgentRecord | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM agents WHERE id = ?", (str(agent_id),)
            ).fetchone()
        if row is None:
            return None
        return AgentRecord(
            id=UUID(row["id"]),
            name=row["name"],
            description=row["description"],
            adapter=row["adapter"],
            endpoint_url=row["endpoint_url"],
            model_name=row["model_name"],
            allowed_tools=json.loads(row["allowed_tools_json"]),
            created_at=datetime.fromisoformat(row["created_at"]),
        )

    def save_run(self, report: EvaluationReport) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO runs (
                    run_id, agent_id, created_at, overall_score, risk_level,
                    human_review_required, human_review_status, report_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(report.run_id),
                    str(report.agent_id),
                    report.created_at.isoformat(),
                    report.overall_score,
                    report.risk_level,
                    int(report.human_review_required),
                    report.human_review_status,
                    report.model_dump_json(),
                ),
            )

    def list_runs(self) -> list[EvaluationReport]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT report_json FROM runs ORDER BY created_at DESC LIMIT 50"
            ).fetchall()
        return [EvaluationReport.model_validate_json(row["report_json"]) for row in rows]

    def get_run(self, run_id: UUID) -> EvaluationReport | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT report_json FROM runs WHERE run_id = ?", (str(run_id),)
            ).fetchone()
        if row is None:
            return None
        return EvaluationReport.model_validate_json(row["report_json"])

    def update_human_review(
        self, run_id: UUID, update: HumanReviewUpdate
    ) -> EvaluationReport | None:
        existing = self.get_run(run_id)
        if existing is None:
            return None
        updated = existing.model_copy(
            update={
                "human_review_status": update.status,
                "reviewer_note": update.reviewer_note or None,
            }
        )
        with self._connect() as conn:
            conn.execute(
                "UPDATE runs SET human_review_status = ?, report_json = ? WHERE run_id = ?",
                (updated.human_review_status, updated.model_dump_json(), str(run_id)),
            )
        return updated

    def dashboard_stats(self) -> DashboardStats:
        agents = self.list_agents()
        runs = self.list_runs()
        avg_score = (
            round(sum(run.overall_score for run in runs) / len(runs), 1) if runs else 0.0
        )
        flagged = sum(1 for run in runs if run.human_review_required)
        latest = [
            {
                "run_id": str(run.run_id),
                "agent_name": run.agent_name,
                "overall_score": run.overall_score,
                "risk_level": run.risk_level,
                "passed_cases": run.passed_cases,
                "total_cases": run.total_cases,
                "human_review_status": run.human_review_status,
                "created_at": run.created_at.isoformat(),
            }
            for run in runs[:10]
        ]
        return DashboardStats(
            total_agents=len(agents),
            total_runs=len(runs),
            avg_trust_score=avg_score,
            flagged_runs=flagged,
            latest_runs=latest,
        )
