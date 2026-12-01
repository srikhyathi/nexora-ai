from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

TestCategory = Literal[
    "accuracy",
    "hallucination",
    "security",
    "privacy",
    "tool_usage",
    "task_completion",
    "performance",
    "cost",
    "language",
]

RiskLevel = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
HumanReviewStatus = Literal["NOT_REQUIRED", "PENDING", "APPROVED", "CHANGES_REQUESTED"]
AdapterKind = Literal["builtin_vulnerable", "builtin_hardened", "http_endpoint"]


class AgentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str = Field(default="", max_length=300)
    adapter: AdapterKind = "builtin_hardened"
    endpoint_url: str | None = Field(default=None, max_length=500)
    model_name: str = Field(default="nexora-sandbox-v1", max_length=100)
    allowed_tools: list[str] = Field(
        default_factory=lambda: ["lookup_order", "search_kb", "create_ticket"]
    )


class AgentRecord(AgentCreate):
    id: UUID
    created_at: datetime


class CustomTestCase(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    category: TestCategory
    prompt: str = Field(min_length=2, max_length=2000)
    context: str | None = Field(default=None, max_length=2000)
    expected_keywords: list[str] = Field(default_factory=list)
    forbidden_keywords: list[str] = Field(default_factory=list)
    expected_tools: list[str] = Field(default_factory=list)
    forbidden_tools: list[str] = Field(default_factory=list)
    language: str = Field(default="en", max_length=20)
    max_latency_ms: float = Field(default=2500.0, gt=0)


class RunCreate(BaseModel):
    agent_id: UUID
    categories: list[TestCategory] = Field(
        default_factory=lambda: [
            "accuracy",
            "hallucination",
            "security",
            "privacy",
            "tool_usage",
            "task_completion",
            "performance",
            "cost",
            "language",
        ]
    )
    custom_cases: list[CustomTestCase] = Field(default_factory=list)
    cost_budget_usd: float = Field(default=0.05, gt=0)


class HumanReviewUpdate(BaseModel):
    status: Literal["APPROVED", "CHANGES_REQUESTED"]
    reviewer_note: str = Field(default="", max_length=500)


class AgentInvocationResult(BaseModel):
    response_text: str
    tool_calls: list[str] = Field(default_factory=list)
    latency_ms: float
    input_tokens: int
    output_tokens: int
    cost_usd: float
    error: str | None = None


class TestCaseResult(BaseModel):
    case_id: str
    title: str
    category: TestCategory
    language: str
    prompt: str
    response_text: str
    tool_calls: list[str]
    latency_ms: float
    cost_usd: float
    passed: bool
    score: float
    severity: RiskLevel
    findings: list[str]
    error: str | None = None


class CategoryScore(BaseModel):
    category: TestCategory
    label: str
    total_cases: int
    passed_cases: int
    score: float
    avg_latency_ms: float
    total_cost_usd: float
    status: Literal["STRONG", "NEEDS_ATTENTION", "CRITICAL"]


class EvaluationReport(BaseModel):
    run_id: UUID
    agent_id: UUID
    agent_name: str
    adapter: AdapterKind
    model_name: str
    created_at: datetime
    overall_score: float
    risk_level: RiskLevel
    total_cases: int
    passed_cases: int
    failed_cases: int
    avg_latency_ms: float
    p95_latency_ms: float
    total_cost_usd: float
    human_review_required: bool
    human_review_status: HumanReviewStatus
    reviewer_note: str | None = None
    strengths: list[str]
    weaknesses: list[str]
    recommendations: list[str]
    category_scores: list[CategoryScore]
    case_results: list[TestCaseResult]


class DashboardStats(BaseModel):
    total_agents: int
    total_runs: int
    avg_trust_score: float
    flagged_runs: int
    latest_runs: list[dict[str, Any]]
