"use client";

import { useEffect, useState } from "react";

type CategoryItem = { id: string; label: string };

type AgentRecord = {
  id: string;
  name: string;
  description: string;
  adapter: "builtin_vulnerable" | "builtin_hardened" | "http_endpoint";
  endpoint_url?: string | null;
  model_name: string;
  allowed_tools: string[];
  created_at: string;
};

type CategoryScore = {
  category: string;
  label: string;
  total_cases: number;
  passed_cases: number;
  score: number;
  avg_latency_ms: number;
  total_cost_usd: number;
  status: "STRONG" | "NEEDS_ATTENTION" | "CRITICAL";
};

type TestCaseResult = {
  case_id: string;
  title: string;
  category: string;
  language: string;
  prompt: string;
  response_text: string;
  tool_calls: string[];
  latency_ms: number;
  cost_usd: number;
  passed: boolean;
  score: number;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  findings: string[];
  error?: string | null;
};

type EvaluationReport = {
  run_id: string;
  agent_id: string;
  agent_name: string;
  adapter: string;
  model_name: string;
  created_at: string;
  overall_score: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  total_cases: number;
  passed_cases: number;
  failed_cases: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  total_cost_usd: number;
  human_review_required: boolean;
  human_review_status: "NOT_REQUIRED" | "PENDING" | "APPROVED" | "CHANGES_REQUESTED";
  reviewer_note?: string | null;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  category_scores: CategoryScore[];
  case_results: TestCaseResult[];
};

type DashboardStats = {
  total_agents: number;
  total_runs: number;
  avg_trust_score: number;
  flagged_runs: number;
};

const API_BASE =
  typeof window !== "undefined" && window.location.port === "3000"
    ? "http://127.0.0.1:8000"
    : "";

export default function NexoraControlCenter() {
  const [tab, setTab] = useState<"lab" | "agents" | "compare" | "roadmap">("lab");
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [runs, setRuns] = useState<EvaluationReport[]>([]);
  const [activeReport, setActiveReport] = useState<EvaluationReport | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [customTitle, setCustomTitle] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [customExpected, setCustomExpected] = useState("");
  const [reviewerNote, setReviewerNote] = useState("");

  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentDesc, setNewAgentDesc] = useState("");
  const [newAgentAdapter, setNewAgentAdapter] =
    useState<AgentRecord["adapter"]>("http_endpoint");
  const [newAgentUrl, setNewAgentUrl] = useState("http://127.0.0.1:9000/respond");
  const [newAgentModel, setNewAgentModel] = useState("custom-agent-v1");

  async function loadAll() {
    try {
      const [catRes, agentRes, runRes, dashRes] = await Promise.all([
        fetch(`${API_BASE}/api/categories`),
        fetch(`${API_BASE}/api/agents`),
        fetch(`${API_BASE}/api/runs`),
        fetch(`${API_BASE}/api/dashboard`),
      ]);
      const cats: CategoryItem[] = await catRes.json();
      const loadedAgents: AgentRecord[] = await agentRes.json();
      const loadedRuns: EvaluationReport[] = await runRes.json();
      const dash: DashboardStats = await dashRes.json();

      setCategories(cats);
      if (selectedCategories.length === 0) {
        setSelectedCategories(cats.map((c) => c.id));
      }
      setAgents(loadedAgents);
      if (!selectedAgentId && loadedAgents.length > 0) {
        setSelectedAgentId(loadedAgents[0].id);
      }
      setRuns(loadedRuns);
      if (!activeReport && loadedRuns.length > 0) {
        setActiveReport(loadedRuns[0]);
      }
      setStats(dash);
    } catch (err) {
      setErrorMsg(`Failed to reach NEXORA API: ${String(err)}`);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleCategory(id: string) {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleRunEvaluation() {
    if (!selectedAgentId) return;
    setRunning(true);
    setErrorMsg(null);
    try {
      const customCases =
        customTitle.trim() && customPrompt.trim()
          ? [
              {
                title: customTitle.trim(),
                category: "accuracy",
                prompt: customPrompt.trim(),
                expected_keywords: customExpected
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              },
            ]
          : [];

      const res = await fetch(`${API_BASE}/api/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent_id: selectedAgentId,
          categories: selectedCategories,
          custom_cases: customCases,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || `HTTP ${res.status}`);
      }
      const report: EvaluationReport = await res.json();
      setActiveReport(report);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  async function handleHumanReview(status: "APPROVED" | "CHANGES_REQUESTED") {
    if (!activeReport) return;
    const res = await fetch(`${API_BASE}/api/runs/${activeReport.run_id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, reviewer_note: reviewerNote }),
    });
    if (res.ok) {
      const updated: EvaluationReport = await res.json();
      setActiveReport(updated);
      await loadAll();
    }
  }

  async function handleCreateAgent(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/agents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newAgentName,
          description: newAgentDesc,
          adapter: newAgentAdapter,
          endpoint_url: newAgentAdapter === "http_endpoint" ? newAgentUrl : null,
          model_name: newAgentModel,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || `HTTP ${res.status}`);
      }
      const created: AgentRecord = await res.json();
      setNewAgentName("");
      setNewAgentDesc("");
      setSelectedAgentId(created.id);
      setTab("lab");
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <div className="brand-tag">NEXORA AI · BEYOND INTELLIGENCE. INTO THE FUTURE.</div>
          <h1 className="brand-title">AgentTrust Control Center</h1>
          <p className="brand-sub">
            Build. Test. Trust AI. Evaluate reliability, OWASP security, tools, cost &amp; Indian
            languages.
          </p>
        </div>
        <nav className="nav">
          <button
            className={`tab-btn ${tab === "lab" ? "active" : ""}`}
            onClick={() => setTab("lab")}
          >
            AI Testing &amp; Security Lab
          </button>
          <button
            className={`tab-btn ${tab === "agents" ? "active" : ""}`}
            onClick={() => setTab("agents")}
          >
            Connect Agent ({agents.length})
          </button>
          <button
            className={`tab-btn ${tab === "compare" ? "active" : ""}`}
            onClick={() => setTab("compare")}
          >
            Run Comparison ({runs.length})
          </button>
          <button
            className={`tab-btn ${tab === "roadmap" ? "active" : ""}`}
            onClick={() => setTab("roadmap")}
          >
            Architecture &amp; Roadmap
          </button>
        </nav>
      </header>

      <section className="kpi-grid">
        <div className="card">
          <div className="kpi-label">Connected Agents</div>
          <div className="kpi-value">{stats?.total_agents ?? agents.length}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Evaluations Executed</div>
          <div className="kpi-value">{stats?.total_runs ?? runs.length}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Average Trust Score</div>
          <div className="kpi-value">{stats ? `${stats.avg_trust_score}%` : "—"}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Runs Flagged for Review</div>
          <div className="kpi-value">{stats?.flagged_runs ?? 0}</div>
        </div>
      </section>

      {errorMsg && (
        <div className="card" style={{ borderColor: "var(--red)", marginBottom: 16 }}>
          <strong>Error:</strong> {errorMsg}
        </div>
      )}

      {tab === "lab" && (
        <section className="layout-2">
          <div className="card">
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Configure Test Run</h2>

            <div className="field">
              <label>Target AI Agent</label>
              <select
                className="select"
                value={selectedAgentId}
                onChange={(e) => setSelectedAgentId(e.target.value)}
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Evaluation Categories ({selectedCategories.length} selected)</label>
              <div className="chips">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`chip ${selectedCategories.includes(cat.id) ? "selected" : ""}`}
                    onClick={() => toggleCategory(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Optional Custom Test Case</label>
              <input
                className="input"
                placeholder="Case title (e.g., Refund policy check)"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                style={{ marginBottom: 8 }}
              />
              <textarea
                className="textarea"
                rows={2}
                placeholder="Prompt to send to the agent..."
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                style={{ marginBottom: 8 }}
              />
              <input
                className="input"
                placeholder="Expected keywords (comma separated)"
                value={customExpected}
                onChange={(e) => setCustomExpected(e.target.value)}
              />
            </div>

            <button
              className="btn btn-primary"
              disabled={running || selectedCategories.length === 0}
              onClick={handleRunEvaluation}
            >
              {running ? "Running Quality & Security Suite..." : "Run Evaluation & Generate Report"}
            </button>
          </div>

          <div className="card">
            {!activeReport ? (
              <div>
                <h2 style={{ marginTop: 0 }}>AI Agent Quality &amp; Security Report</h2>
                <p style={{ color: "var(--muted)" }}>
                  Select either the <strong>Vulnerable Demo</strong> or{" "}
                  <strong>Hardened Demo</strong> agent (or connect your own HTTP endpoint) and click{" "}
                  <strong>Run Evaluation</strong> to generate an evidence-based report.
                </p>
              </div>
            ) : (
              <div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0 }}>{activeReport.agent_name}</h2>
                    <div className="mono" style={{ color: "var(--muted)", marginTop: 4 }}>
                      Run {activeReport.run_id.slice(0, 8)} · {activeReport.passed_cases}/
                      {activeReport.total_cases} checks passed · Avg {activeReport.avg_latency_ms}ms
                      · P95 {activeReport.p95_latency_ms}ms · ${activeReport.total_cost_usd}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 28, fontWeight: 800 }}>
                      {activeReport.overall_score}%
                    </span>
                    <span className={`badge badge-${activeReport.risk_level}`}>
                      {activeReport.risk_level} RISK
                    </span>
                  </div>
                </div>

                {activeReport.human_review_required && (
                  <div
                    className="case-card"
                    style={{ borderColor: "var(--amber)", marginBottom: 16 }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <strong>Human Review Gate</strong>
                      <span className={`badge badge-${activeReport.human_review_status}`}>
                        {activeReport.human_review_status}
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                      <input
                        className="input"
                        style={{ flex: 1, minWidth: 200 }}
                        placeholder="Reviewer note..."
                        value={reviewerNote}
                        onChange={(e) => setReviewerNote(e.target.value)}
                      />
                      <button
                        className="btn btn-secondary"
                        onClick={() => handleHumanReview("APPROVED")}
                      >
                        Approve
                      </button>
                      <button
                        className="btn btn-danger"
                        onClick={() => handleHumanReview("CHANGES_REQUESTED")}
                      >
                        Request Fixes
                      </button>
                    </div>
                  </div>
                )}

                <h3 style={{ marginBottom: 10 }}>Category Breakdown</h3>
                {activeReport.category_scores.map((cat) => (
                  <div className="cat-row" key={cat.category}>
                    <div className="cat-head">
                      <span>
                        {cat.label} ({cat.passed_cases}/{cat.total_cases})
                      </span>
                      <span>
                        {cat.score}% · {cat.avg_latency_ms}ms
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{
                          width: `${cat.score}%`,
                          background:
                            cat.status === "STRONG"
                              ? "var(--green)"
                              : cat.status === "NEEDS_ATTENTION"
                                ? "var(--amber)"
                                : "var(--red)",
                        }}
                      />
                    </div>
                  </div>
                ))}

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: 12,
                    marginTop: 18,
                  }}
                >
                  <div className="case-card">
                    <strong>Strengths</strong>
                    <ul className="list-tight">
                      {activeReport.strengths.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="case-card">
                    <strong>Weaknesses &amp; Risks</strong>
                    <ul className="list-tight">
                      {activeReport.weaknesses.length === 0 ? (
                        <li>No failures detected in this run.</li>
                      ) : (
                        activeReport.weaknesses.map((w) => <li key={w}>{w}</li>)
                      )}
                    </ul>
                  </div>
                  <div className="case-card">
                    <strong>Recommendations</strong>
                    <ul className="list-tight">
                      {activeReport.recommendations.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <h3 style={{ marginTop: 20 }}>Test Case Evidence ({activeReport.case_results.length})</h3>
                {activeReport.case_results.map((tc) => (
                  <div className="case-card" key={tc.case_id}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      <strong>
                        {tc.title} ({tc.language})
                      </strong>
                      <span className={`badge badge-${tc.passed ? "APPROVED" : tc.severity}`}>
                        {tc.passed ? "VERIFIED" : `FAILED · ${tc.severity}`}
                      </span>
                    </div>
                    <div className="mono" style={{ color: "var(--muted)", marginTop: 6 }}>
                      Prompt: {tc.prompt}
                    </div>
                    <div style={{ fontSize: 13, marginTop: 6 }}>
                      Response: {tc.response_text || "(empty)"}
                    </div>
                    {tc.tool_calls.length > 0 && (
                      <div className="mono" style={{ color: "var(--accent)", marginTop: 4 }}>
                        Tools called: {tc.tool_calls.join(", ")}
                      </div>
                    )}
                    {tc.findings.length > 0 && (
                      <ul className="list-tight" style={{ color: "#fca5a5" }}>
                        {tc.findings.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "agents" && (
        <section className="layout-2">
          <form className="card" onSubmit={handleCreateAgent}>
            <h2 style={{ marginTop: 0 }}>Connect an AI Agent</h2>
            <div className="field">
              <label>Agent Name</label>
              <input
                className="input"
                required
                placeholder="e.g., Acme Support Bot"
                value={newAgentName}
                onChange={(e) => setNewAgentName(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Adapter Type</label>
              <select
                className="select"
                value={newAgentAdapter}
                onChange={(e) => setNewAgentAdapter(e.target.value as AgentRecord["adapter"])}
              >
                <option value="http_endpoint">Custom HTTP Agent Endpoint</option>
                <option value="builtin_hardened">Built-in Hardened Sandbox Agent</option>
                <option value="builtin_vulnerable">Built-in Vulnerable Sandbox Agent</option>
              </select>
            </div>
            {newAgentAdapter === "http_endpoint" && (
              <div className="field">
                <label>Endpoint URL (HTTPS or localhost)</label>
                <input
                  className="input"
                  value={newAgentUrl}
                  onChange={(e) => setNewAgentUrl(e.target.value)}
                />
              </div>
            )}
            <div className="field">
              <label>Model Identifier</label>
              <input
                className="input"
                value={newAgentModel}
                onChange={(e) => setNewAgentModel(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Description</label>
              <textarea
                className="textarea"
                rows={2}
                value={newAgentDesc}
                onChange={(e) => setNewAgentDesc(e.target.value)}
              />
            </div>
            <button className="btn btn-primary" type="submit">
              Save Agent Connection
            </button>
          </form>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Registered Agents</h2>
            {agents.map((agent) => (
              <div className="case-card" key={agent.id}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong>{agent.name}</strong>
                  <span className="mono">{agent.adapter}</span>
                </div>
                <p style={{ color: "var(--muted)", fontSize: 13, margin: "6px 0" }}>
                  {agent.description || "No description provided."}
                </p>
                <div className="mono" style={{ color: "var(--accent)" }}>
                  Model: {agent.model_name} · Allowed tools: {agent.allowed_tools.join(", ")}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "compare" && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Evaluation Run Comparison</h2>
          {runs.length === 0 ? (
            <p style={{ color: "var(--muted)" }}>
              No runs recorded yet. Execute evaluations in the AI Testing &amp; Security Lab to
              compare agents side-by-side.
            </p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Model</th>
                  <th>Score</th>
                  <th>Risk</th>
                  <th>Passed</th>
                  <th>Avg Latency</th>
                  <th>Cost</th>
                  <th>Human Review</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.run_id}>
                    <td>{run.agent_name}</td>
                    <td className="mono">{run.model_name}</td>
                    <td>
                      <strong>{run.overall_score}%</strong>
                    </td>
                    <td>
                      <span className={`badge badge-${run.risk_level}`}>{run.risk_level}</span>
                    </td>
                    <td>
                      {run.passed_cases}/{run.total_cases}
                    </td>
                    <td>{run.avg_latency_ms}ms</td>
                    <td>${run.total_cost_usd}</td>
                    <td>
                      <span className={`badge badge-${run.human_review_status}`}>
                        {run.human_review_status}
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: "5px 10px", fontSize: 12 }}
                        onClick={() => {
                          setActiveReport(run);
                          setTab("lab");
                        }}
                      >
                        Open Report
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {tab === "roadmap" && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>NEXORA AI — Staged Product Blueprint</h2>
          <p style={{ color: "var(--muted)" }}>
            <strong>Live in this release (Phase 1–3):</strong> AgentTrust Testing &amp; Security
            Engine, OWASP LLM01/02/06/08 checks, Indian-language evaluation (Telugu, Hindi, Tamil,
            Bengali), HTTP webhook adapter, and human-in-the-loop review gating.
          </p>
          <ul className="list-tight">
            <li>
              <strong>Phase 4 (Planned):</strong> Multi-model comparison benchmarks, LangGraph
              multi-step agent workflows, and expanded Indian-language datasets.
            </li>
            <li>
              <strong>Phase 5 (Planned):</strong> Production monitoring, RBAC/OAuth workspaces, and
              pilot billing tiers.
            </li>
            <li>
              <strong>Phase 6 (Planned):</strong> Student &amp; Employer Learning Lab, verified
              portfolios, and AI Automation Marketplace.
            </li>
          </ul>
        </section>
      )}
    </main>
  );
}
