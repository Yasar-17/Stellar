<div align="center">
  <img src="apps/stellar-frontend/src/assets/stellar-logo.png" alt="Stellar" height="64" />

  <h3>Self-Hosted LLM Observability, Evaluation &amp; Prompt Management</h3>

  <p>
    Standalone local platform for tracing LLM calls, evaluating datasets and test suites, managing prompts, and running experiments.
  </p>
</div>

---

## ✨ What's Included

- **Observability** — Inspect threads, traces, spans, token usage, latency, and estimated costs.
- **Development** — Prompt library, agent & prompt playgrounds, and optimization runs.
- **Evaluation** — Datasets, test suites, experiments, and annotation queues.
- **Production** — Online evaluation rules, dashboards, and alerts.
- **Demo Data** — Pre-seeded `Stellar Demo Agent Observability` project with sample traces, datasets, prompts, and experiments.

---

## 📋 Prerequisites

| Requirement | Notes |
| --- | --- |
| **Docker & Docker Compose v2** | Docker Engine / Docker Desktop running locally |
| **Python 3.10+** *(optional)* | Only needed if you want to send traces via the SDK |

> On Linux, ensure your user belongs to the `docker` group (or run with `sudo` / `sg docker -c '...'`).

---

## 🚀 Quick Start

### Linux / macOS

```bash
# 1. Enter the project directory
cd stellar

# 2. Build local images and start all services (first run)
./opik.sh --build
```

For subsequent runs (when images are already built):

```bash
./opik.sh
```

### Windows (PowerShell)

```powershell
# 1. Enter the project directory
cd stellar

# 2. Build local images and start all services (first run)
.\opik.ps1 --build
```

For subsequent runs:

```powershell
.\opik.ps1
```

Once startup finishes, open the dashboard in your browser:

```text
http://localhost:5173
```

---

## 🛠️ Common Commands

| Action | Linux / macOS | Windows (PowerShell) |
| --- | --- | --- |
| **Start platform** | `./opik.sh` | `.\opik.ps1` |
| **Rebuild & start** | `./opik.sh --build` | `.\opik.ps1 --build` |
| **Check container health** | `./opik.sh --verify` | `.\opik.ps1 --verify` |
| **Show status & URL** | `./opik.sh --info` | `.\opik.ps1 --info` |
| **Stop containers** | `./opik.sh --stop` | `.\opik.ps1 --stop` |
| **Wipe all data & volumes** | `./opik.sh --clean` | `.\opik.ps1 --clean` |
| **Expose all service ports** | `./opik.sh --port-mapping` | `.\opik.ps1 --port-mapping` |
| **Show all options** | `./opik.sh --help` | `.\opik.ps1 --help` |

---

## 🔌 Sending Traces from Python

Install the compatible client SDK in your Python environment and point it to your local Stellar backend:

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

---

## 📁 Project Structure

```text
stellar/
├── apps/
│   ├── stellar-frontend/                  # React + Vite web UI (served at :5173)
│   ├── stellar-backend/                   # Core Java REST API & migrations
│   ├── stellar-python-backend/            # Python evaluator, optimizer & demo seeder
│   ├── stellar-guardrails-backend/        # Optional guardrails service
│   └── stellar-sandbox-executor-python/   # Sandboxed Python code execution
├── deployment/
│   ├── docker-compose/                    # Docker Compose & Nginx configurations
│   └── helm_chart/stellar/                # Kubernetes Helm chart
├── extensions/
│   └── cursor/                            # Cursor chat export extension
├── scripts/                               # Worktree, port & local dev runner helpers
├── sdks/                                  # Python, TypeScript, GenUI & Optimizer SDK sources
├── opik.sh                                # Linux / macOS launcher
└── opik.ps1                               # Windows PowerShell launcher
```
