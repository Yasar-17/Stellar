<div align="center">
  <img src="apps/stellar-frontend/src/assets/stellar-logo.png" alt="Stellar" height="64" />

  <h3>Self-Hosted LLM Observability, Guardrails, LLM Gateway &amp; Evaluation Platform</h3>

  <p>
    Full-stack local AI engineering workspace for tracing LLM &amp; multi-agent workflows, caching and routing proxy traffic, enforcing active safety guardrails, running statistical experiment comparisons, and gating CI/CD deployments.
  </p>
</div>

---

## ✨ What's Included

- **Modern Minimal Studio UI (60:30:10 System)** — Cohesive Home-inspired floating cards (`--surface-1`) and structured cool-slate chrome (`--surface-2`) over a neutral canvas (`--surface-canvas`), unified Light & Dark modes, 1-click theme toggle, `Cmd+K` / `Ctrl+K` Spotlight Command Palette, live system health popover, `?` keyboard shortcut reference, and refined chart visualizations (luminous monotone area/line curves, rounded bar charts, radar plots, and tabular-num KPI tiles).
- **Bento Project Home & Presets** — Project cockpit featuring telemetry curves, KPI summary cards, radial health breakdown, asset rankings, and 1-click dashboard presets (*RAG Quality & Grounding*, *Agent Reliability & Latency*, *LLM FinOps & Token Spend*) with chart-to-logs drill-downs.
- **Deep Trace & Agent Inspector** — Live Tail polling, `j` / `k` keyboard triage, sticky trace telemetry bar, luminous monotone area metric trends in Logs, segmented **Waterfall | Flamegraph | Agent Graph** span visualizer, and side-by-side **RAG Grounding** view.
- **Unified OpenAI-Compatible Proxy & Redis Semantic Cache** — Drop-in `/api/v1/proxy/chat/completions` gateway with automatic ClickHouse trace/span logging (`TTFT`, tokens, latency, cost), fallback routing (`X-Stellar-Fallback-Model`), and sub-50ms Redis caching (`X-Stellar-Cache: true`).
- **Active Guardrails & PII/Secrets Redaction** — Real-time validation for PII, prompt injection, API secrets, topic rules, and JSON schema contracts (`block` / `redact` / `log_only`) with an interactive Policy Builder & live sandbox UI.
- **Playground Streaming & Statistical Evaluation** — Live `tok/s`, `TTFT`, token, and cost pills; Trace-to-Playground hydration; Experiment **Regression Spotlight**, inline word/line diffs, 95% bootstrap CIs, two-sided `p-value` significance badges, Quality-vs-Cost Pareto charts, and human-vs-judge **Cohen's Kappa ($\kappa$)** agreement in `SMEFlowPage`.
- **Local Auth, RBAC & CI/CD Regression Gate** — Local MySQL + BCrypt + JWT auth (`ADMIN`, `DEVELOPER`, `ANNOTATOR`), workspace API keys, `stellar-gate` CLI (`opik.cli.gate`), GitHub Action workflow, and reproducible Python benchmark suite (`benchmarks/`).
- **Rich Demo & Time-Series Seeders** — Pre-seeded demo workspace plus 30-day edge-to-edge trace/thread/experiment telemetry and sample educational datasets.

---

## 📋 Prerequisites

| Requirement | Notes |
| --- | --- |
| **Docker & Docker Compose v2** | Docker Engine / Docker Desktop running locally |
| **Python 3.10+** *(optional)* | Needed for the Python SDK, data seeders, `stellar-gate` CLI, or benchmarks |

> On Linux, ensure your user belongs to the `docker` group (or run with `sudo` / `sg docker -c '...'`).

---

## 🚀 Quick Start

### Recommended: Lightweight Mode (`--lite`)

Ideal for laptops and local development — caps service memory via `deployment/docker-compose/docker-compose.lite.yaml` (~4–5 GB total container limits) while keeping heavy optional telemetry (`jaeger`, `otel-collector`) and GPU guardrails opt-in:

```bash
cd stellar

# First run: build local images and start the lite stack
./opik.sh --lite --build

# Subsequent starts
./opik.sh --lite
```

### Standard Mode

#### Linux / macOS

```bash
cd stellar
./opik.sh --build    # First run
./opik.sh            # Subsequent runs
```

#### Windows (PowerShell)

```powershell
cd stellar
.\opik.ps1 --build   # First run
.\opik.ps1           # Subsequent runs
```

Once healthy, open Stellar in your browser:

```text
http://localhost:5173
```

---

## 🛠️ Common Commands

| Action | Linux / macOS | Windows (PowerShell) |
| --- | --- | --- |
| **Start lite stack (recommended)** | `./opik.sh --lite` | `.\opik.ps1` |
| **Rebuild & start lite stack** | `./opik.sh --lite --build` | `.\opik.ps1 --build` |
| **Start standard full stack** | `./opik.sh` | `.\opik.ps1` |
| **Enable CPU Guardrails service** | `./opik.sh --lite --guardrails-cpu` | — |
| **Enable GPU Guardrails service** | `./opik.sh --guardrails` | — |
| **Check container health** | `./opik.sh --verify` | `.\opik.ps1 --verify` |
| **Show status & URL** | `./opik.sh --info` | `.\opik.ps1 --info` |
| **Trigger built-in demo data** | `./opik.sh --demo-data` | `.\opik.ps1 --demo-data` |
| **Stop containers** | `./opik.sh --stop` | `.\opik.ps1 --stop` |
| **Wipe all data & volumes** | `./opik.sh --clean` | `.\opik.ps1 --clean` |
| **Expose all service ports** | `./opik.sh --port-mapping` | `.\opik.ps1 --port-mapping` |
| **Show all options** | `./opik.sh --help` | `.\opik.ps1 --help` |

---

## 🔌 Sending Traces & Using the LLM Proxy Gateway

### Option A — Python SDK

```bash
pip install opik
```

```python
import os
import opik

os.environ["OPIK_URL_OVERRIDE"] = "http://localhost:5173/api"

client = opik.Opik(project_name="my-first-project")
trace = client.trace(
    name="hello-stellar",
    input={"prompt": "Hello!"},
    output={"response": "Hi there!"},
)
trace.end()
```

### Option B — Zero-Code OpenAI-Compatible Proxy Gateway

Point any OpenAI-compatible client directly at Stellar's proxy (`/api/v1/proxy`) to capture traces, TTFT, tokens, cost, Redis caching, and guardrails automatically:

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:5173/api/v1/proxy",
    api_key="your-upstream-or-stellar-key",
    default_headers={
        "X-Stellar-Project": "Default Project",
        "X-Stellar-Cache": "true",
    },
)
```

---

## 📊 Sample Datasets, Visualizations & Benchmarks

### Seed Rich Sample Datasets & 30-Day Charts

Populate existing projects with multi-turn sample datasets and smooth, zero-error 30-day telemetry, threads, feedback scores, experiments, and presentation dashboards:

```bash
cd stellar
python3 scripts/seed_sample_datasets.py
python3 scripts/seed_visualizations.py --force

# Optional: include synthetic failed traces for error-filtering demos
python3 scripts/seed_visualizations.py --force --with-errors
```

### CI/CD Regression Gate (`stellar-gate`)

Install the local Python SDK (`pip install -e sdks/python`) to use `stellar-gate`, or see [stellar-eval-gate.yml](.github/workflows/stellar-eval-gate.yml) for GitHub Actions integration:

```bash
stellar-gate \
  --base-url http://localhost:5173/api \
  --suite-id <test-suite-id> \
  --min-score 0.85 \
  --max-p95-latency-ms 2500
```

### Reproducible Benchmark Suite

Run all 4 evaluation benchmarks (Guardrails P/R/F1 & overhead, Semantic Cache savings, Judge vs. SME Cohen's $\kappa$, and `--lite` resource footprint):

```bash
cd stellar

# Offline reproducible baseline
python3 benchmarks/run_all_benchmarks.py --dry-run

# Live against running Stellar stack
python3 benchmarks/run_all_benchmarks.py --live --base-url http://localhost:5173/api
```

Reports are written to `benchmarks/results/latest_report.md` and `benchmarks/results/latest_results.json`.

---

## 📁 Project Structure

```text
stellar/
├── .github/workflows/
│   └── stellar-eval-gate.yml              # GitHub Actions eval regression gate template
├── apps/
│   ├── stellar-frontend/                  # React + Vite + Recharts Studio UI (:5173)
│   ├── stellar-backend/                   # Core Java REST API, LLM Proxy, Auth/RBAC & Liquibase
│   ├── stellar-python-backend/            # Python evaluator, optimizer & demo data generator
│   ├── stellar-guardrails-backend/        # Active Guardrails validators (PII, Injection, Secrets, Schema)
│   └── stellar-sandbox-executor-python/   # Sandboxed Python code execution
├── benchmarks/                            # Reproducible benchmark scripts & Markdown report generator
├── deployment/
│   ├── docker-compose/
│   │   ├── docker-compose.yaml            # Full Docker Compose stack
│   │   └── docker-compose.lite.yaml       # Lightweight ~4-5 GB RAM override (--lite)
│   └── helm_chart/stellar/                # Kubernetes Helm chart
├── extensions/
│   └── cursor/                            # Cursor chat export extension
├── scripts/
│   ├── seed_sample_datasets.py            # Educational datasets & items seeder
│   ├── seed_visualizations.py             # 30-day edge-to-edge charts, threads & dashboards seeder
│   └── ...                                # Worktree, port & local dev runner helpers
├── sdks/                                  # Python (`opik` + `stellar-gate`), TS, GenUI & Optimizer SDKs
├── opik.sh                                # Linux / macOS launcher
└── opik.ps1                               # Windows PowerShell launcher
```
