#!/usr/bin/env python3
"""Master runner executing all 4 FYP benchmarks and emitting JSON + Markdown reports."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import time
from typing import Any, Dict

import bench_guardrails
import bench_judge_agreement
import bench_resource_footprint
import bench_semantic_cache


def generate_markdown(results: Dict[str, Any]) -> str:
    g = results["guardrails"]
    c = results["semantic_cache"]
    j = results["judge_alignment"]
    r = results["resource_footprint"]

    lines = [
        "# Stellar — Reproducible FYP Evaluation Report",
        "",
        f"- **Generated:** `{results['generated_at']}`",
        f"- **Mode:** `{results['mode']}`",
        "",
        "## 1. Active Guardrails Detection Performance",
        "",
        "| Metric | Value |",
        "| --- | ---: |",
        f"| Samples Evaluated | `{g['samples']}` |",
        f"| Precision | `{g['precision']:.4f}` |",
        f"| Recall | `{g['recall']:.4f}` |",
        f"| F1-Score | `{g['f1']:.4f}` |",
        f"| Accuracy | `{g['accuracy']:.4f}` |",
        f"| P50 Latency Overhead | `{g['p50_latency_ms']:.3f} ms` |",
        f"| P95 Latency Overhead | `{g['p95_latency_ms']:.3f} ms` |",
        "",
        "## 2. Redis Semantic Cache & Cost Savings",
        "",
        "| Metric | Value |",
        "| --- | ---: |",
        f"| Workload Requests | `{c['total_requests']}` |",
        f"| Exact Hits / Semantic Hits / Misses | `{c['exact_hits']} / {c['semantic_hits']} / {c['misses']}` |",
        f"| Combined Cache Hit Rate | `{c['cache_hit_rate_pct']:.2f}%` |",
        f"| Cost Reduction | `{c['cost_savings_pct']:.2f}%` (`${c['uncached_cost_usd']:.4f}` -> `${c['cached_cost_usd']:.4f}`) |",
        f"| End-to-End Latency Reduction | `{c['latency_reduction_pct']:.2f}%` (`{c['avg_uncached_latency_ms']:.1f} ms` -> `{c['avg_cached_latency_ms']:.1f} ms`) |",
        "",
        "## 3. Human SME vs. LLM-as-a-Judge Calibration",
        "",
        "| Metric | Value |",
        "| --- | ---: |",
        f"| Data Source | `{j['data_source']}` ({j['paired_samples']} pairs) |",
        f"| Cohen's Kappa (κ) | `{j['cohens_kappa']:.4f}` |",
        f"| % Agreement | `{j['percent_agreement']:.2f}%` |",
        f"| Spearman Rank Correlation (ρ) | `{j['spearman_rho']:.4f}` |",
        f"| Mean Absolute Error (MAE) | `{j['mae']:.4f}` |",
        "",
        "## 4. Resource Footprint (`--lite` Profile) & Ingestion Throughput",
        "",
        "| Metric | Value |",
        "| --- | ---: |",
        f"| Measured `--lite` Total RAM | `{r['lite_total_ram_mib']:.1f} MiB` (`{r['lite_total_ram_gib']:.2f} GiB`) |",
        f"| Standard Stack Baseline RAM | `{r['standard_baseline_ram_mib']:.1f} MiB` |",
        f"| Memory Footprint Reduction | `{r['ram_savings_pct']:.2f}%` |",
        f"| Batch Trace Ingestion Rate | `{r['batch_ingestion_traces_per_sec']} traces/sec` |",
        "",
    ]

    if r.get("container_ram_mib"):
        lines.extend([
            "### Live Container Memory Breakdown",
            "",
            "| Container | Memory (MiB) |",
            "| --- | ---: |",
        ])
        for name, mib in sorted(r["container_ram_mib"].items()):
            lines.append(f"| `{name}` | `{mib:.2f} MiB` |")
        lines.append("")

    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run full Stellar FYP benchmark suite.")
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--base-url", default="http://localhost:5173/api")
    args = parser.parse_args()

    live = bool(args.live and not args.dry_run)
    results = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "mode": "live" if live else "dry_run",
        "guardrails": bench_guardrails.run_benchmark(live=live, base_url=args.base_url),
        "semantic_cache": bench_semantic_cache.run_benchmark(live=live, base_url=args.base_url),
        "judge_alignment": bench_judge_agreement.run_benchmark(live=live, base_url=args.base_url),
        "resource_footprint": bench_resource_footprint.run_benchmark(live=live, base_url=args.base_url),
    }

    out_dir = Path(__file__).resolve().parent / "results"
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "latest_results.json"
    md_path = out_dir / "latest_report.md"

    json_path.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    md_report = generate_markdown(results)
    md_path.write_text(md_report, encoding="utf-8")

    print(md_report)
    print(f"Saved JSON report to {json_path}")
    print(f"Saved Markdown report to {md_path}")


if __name__ == "__main__":
    main()
