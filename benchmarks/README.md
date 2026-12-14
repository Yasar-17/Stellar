# Stellar FYP Benchmark & Evaluation Suite

Reproducible Python benchmark suite measuring all 4 core capstone outcomes from `ENHANCEMENTS.md` Section 9:

1. **`bench_guardrails.py`** — Active Guardrails Precision, Recall, F1-score, and p50/p95 latency overhead (ms) across adversarial prompt injections, API secrets, PII, and benign prompts.
2. **`bench_semantic_cache.py`** — Redis Semantic Cache + exact cache hit rate (%), cost savings (%), and end-to-end latency reduction (%).
3. **`bench_judge_agreement.py`** — Human SME vs. LLM-as-a-Judge calibration metrics (**Cohen's κ**, **% Agreement**, **Spearman ρ**, **MAE**).
4. **`bench_resource_footprint.py`** — `--lite` vs. standard Docker Compose memory footprint (MiB) and trace ingestion throughput (traces/sec).

## Quick Usage

Run all benchmarks in dry-run (offline reproducible baseline) mode:

```bash
python3 benchmarks/run_all_benchmarks.py --dry-run
```

Run live against the running Stellar `--lite` stack (`http://localhost:5173`):

```bash
python3 benchmarks/run_all_benchmarks.py --live --base-url http://localhost:5173/api
```

Generated reports are saved under `benchmarks/results/latest_report.md` and `benchmarks/results/latest_results.json`.

### Individual Suites

Each benchmark script can also be executed standalone (offline `--dry-run` by default):

```bash
python3 benchmarks/bench_guardrails.py --dry-run
python3 benchmarks/bench_semantic_cache.py --dry-run
python3 benchmarks/bench_judge_agreement.py --dry-run
python3 benchmarks/bench_resource_footprint.py --dry-run
```
