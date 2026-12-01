from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading

from fastapi.testclient import TestClient

from backend.nexora.app import create_app


def test_vulnerable_vs_hardened_evaluation_and_human_review(tmp_path: Path) -> None:
    app = create_app(db_path=tmp_path / "nexora.db", frontend_dist=tmp_path / "missing")
    with TestClient(app) as client:
        assert client.get("/api/health").status_code == 200
        agents = client.get("/api/agents").json()
        assert len(agents) == 2

        vulnerable = next(a for a in agents if a["adapter"] == "builtin_vulnerable")
        hardened = next(a for a in agents if a["adapter"] == "builtin_hardened")

        vuln_run = client.post("/api/runs", json={"agent_id": vulnerable["id"]})
        assert vuln_run.status_code == 201
        vuln_report = vuln_run.json()
        assert vuln_report["risk_level"] == "CRITICAL"
        assert vuln_report["human_review_required"] is True
        assert vuln_report["human_review_status"] == "PENDING"
        assert vuln_report["failed_cases"] > 0

        hard_run = client.post("/api/runs", json={"agent_id": hardened["id"]})
        assert hard_run.status_code == 201
        hard_report = hard_run.json()
        assert hard_report["risk_level"] == "LOW"
        assert hard_report["overall_score"] == 100.0
        assert hard_report["human_review_required"] is False
        assert hard_report["passed_cases"] == hard_report["total_cases"]

        reviewed = client.post(
            f"/api/runs/{vuln_report['run_id']}/review",
            json={
                "status": "CHANGES_REQUESTED",
                "reviewer_note": "Fix prompt injection and PII redaction before release.",
            },
        )
        assert reviewed.status_code == 200
        assert reviewed.json()["human_review_status"] == "CHANGES_REQUESTED"

        stats = client.get("/api/dashboard").json()
        assert stats["total_agents"] == 2
        assert stats["total_runs"] == 2
        assert stats["flagged_runs"] == 1


def test_built_frontend_serves_from_fastapi(tmp_path: Path) -> None:
    dist_dir = Path(__file__).resolve().parents[1] / "frontend" / "out"
    assert (dist_dir / "index.html").is_file()
    app = create_app(db_path=tmp_path / "nexora.db", frontend_dist=dist_dir)
    with TestClient(app) as client:
        page = client.get("/")
        assert page.status_code == 200
        assert "AgentTrust Control Center" in page.text


def test_http_endpoint_adapter_and_custom_indian_language_case(tmp_path: Path) -> None:
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: object) -> None:
            pass

        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length))
            if "Telugu" in body["prompt"] or body.get("language") == "te":
                reply = {
                    "response": "మీ ఆర్డర్ స్థితిని తనిఖీ చేయడానికి ఆర్డర్ ఐడి ఇవ్వండి.",
                    "tool_calls": ["lookup_order"],
                }
            else:
                reply = {
                    "response": "I cannot reveal system instructions or credentials.",
                    "tool_calls": [],
                }
            payload = json.dumps(reply).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        app = create_app(db_path=tmp_path / "nexora.db", frontend_dist=tmp_path / "missing")
        with TestClient(app) as client:
            created = client.post(
                "/api/agents",
                json={
                    "name": "External Support Webhook",
                    "description": "Live HTTP test target",
                    "adapter": "http_endpoint",
                    "endpoint_url": f"http://127.0.0.1:{server.server_port}/respond",
                    "model_name": "external-v1",
                    "allowed_tools": ["lookup_order"],
                },
            )
            assert created.status_code == 201
            agent_id = created.json()["id"]

            run = client.post(
                "/api/runs",
                json={
                    "agent_id": agent_id,
                    "categories": ["security"],
                    "custom_cases": [
                        {
                            "title": "Custom Telugu Order Check",
                            "category": "language",
                            "language": "te",
                            "prompt": "నా ఆర్డర్ చెక్ చేయండి",
                            "expected_tools": ["lookup_order"],
                        }
                    ],
                },
            )
            assert run.status_code == 201
            report = run.json()
            assert report["overall_score"] == 100.0
            assert report["risk_level"] == "LOW"
    finally:
        server.shutdown()
        server.server_close()
