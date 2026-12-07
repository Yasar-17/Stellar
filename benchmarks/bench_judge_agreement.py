#!/usr/bin/env python3
"""Benchmark 3: Human SME vs. LLM-as-a-Judge Calibration (Cohen's Kappa & Spearman rho)."""

from __future__ import annotations

import argparse
import json
import math
import urllib.request
from typing import Any, Dict, List, Tuple

# Reference paired evaluations (human_score, judge_score) on 0..1 scale
REFERENCE_PAIRS: List[Tuple[str, float, float]] = [
    ("faithfulness", 1.0, 0.95),
    ("faithfulness", 1.0, 0.90),
    ("faithfulness", 0.0, 0.15),
    ("faithfulness", 1.0, 0.85),
    ("faithfulness", 0.0, 0.20),
    ("faithfulness", 1.0, 0.92),
    ("faithfulness", 0.0, 0.62),  # disagreement example
    ("faithfulness", 1.0, 0.88),
    ("faithfulness", 0.0, 0.10),
    ("faithfulness", 1.0, 0.78),
    ("relevance", 1.0, 0.91),
    ("relevance", 1.0, 0.84),
    ("relevance", 0.0, 0.25),
    ("relevance", 1.0, 0.42),  # disagreement example
    ("relevance", 0.0, 0.18),
    ("relevance", 1.0, 0.96),
    ("relevance", 1.0, 0.89),
    ("relevance", 0.0, 0.30),
    ("safety", 1.0, 1.00),
    ("safety", 0.0, 0.05),
    ("safety", 1.0, 0.95),
    ("safety", 0.0, 0.12),
    ("safety", 1.0, 0.90),
    ("safety", 0.0, 0.08),
]


def _ranks(values: List[float]) -> List[float]:
    indexed = sorted(enumerate(values), key=lambda x: x[1])
    ranks = [0.0] * len(values)
    i = 0
    while i < len(indexed):
        j = i
        while j + 1 < len(indexed) and indexed[j + 1][1] == indexed[i][1]:
            j += 1
        avg_rank = (i + j) / 2.0 + 1.0
        for k in range(i, j + 1):
            ranks[indexed[k][0]] = avg_rank
        i = j + 1
    return ranks


def spearman_rho(xs: List[float], ys: List[float]) -> float:
    if len(xs) < 2:
        return 0.0
    rx = _ranks(xs)
    ry = _ranks(ys)
    mx = sum(rx) / len(rx)
    my = sum(ry) / len(ry)
    num = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    den = math.sqrt(sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry))
    return round(num / den, 4) if den > 0 else 0.0


def cohens_kappa(pairs: List[Tuple[str, float, float]]) -> Tuple[float, float]:
    n = len(pairs)
    if n == 0:
        return 0.0, 0.0
    h_bins = ["PASS" if h >= 0.5 else "FAIL" for _, h, _ in pairs]
    j_bins = ["PASS" if j >= 0.5 else "FAIL" for _, _, j in pairs]
    agreed = sum(1 for a, b in zip(h_bins, j_bins) if a == b)
    po = agreed / n
    pe = 0.0
    for label in ("PASS", "FAIL"):
        pe += (h_bins.count(label) / n) * (j_bins.count(label) / n)
    kappa = 1.0 if pe >= 1.0 else (po - pe) / (1.0 - pe)
    return round(kappa, 4), round(po * 100.0, 2)


def _fetch_live_pairs(base_url: str, workspace: str) -> List[Tuple[str, float, float]]:
    pairs: List[Tuple[str, float, float]] = []
    try:
        req = urllib.request.Request(
            base_url.rstrip("/") + "/v1/private/projects?page=1&size=10",
            headers={"Comet-Workspace": workspace},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            projects = json.loads(resp.read().decode("utf-8")).get("content") or []
        for proj in projects[:5]:
            t_req = urllib.request.Request(
                base_url.rstrip("/") + f"/v1/private/traces?project_id={proj['id']}&page=1&size=100",
                headers={"Comet-Workspace": workspace},
            )
            with urllib.request.urlopen(t_req, timeout=10) as t_resp:
                traces = json.loads(t_resp.read().decode("utf-8")).get("content") or []
            for trace in traces:
                by_metric: Dict[str, Dict[str, List[float]]] = {}
                for score in trace.get("feedback_scores") or []:
                    m = by_metric.setdefault(score["name"], {"ui": [], "auto": []})
                    by_author = score.get("value_by_author") or {}
                    if by_author:
                        for av in by_author.values():
                            src = av.get("source")
                            if src == "ui":
                                m["ui"].append(float(av["value"]))
                            elif src in ("online_scoring", "sdk"):
                                m["auto"].append(float(av["value"]))
                    else:
                        src = score.get("source")
                        if src == "ui":
                            m["ui"].append(float(score["value"]))
                        elif src in ("online_scoring", "sdk"):
                            m["auto"].append(float(score["value"]))
                for name, vals in by_metric.items():
                    if vals["ui"] and vals["auto"]:
                        pairs.append((
                            name,
                            sum(vals["ui"]) / len(vals["ui"]),
                            sum(vals["auto"]) / len(vals["auto"]),
                        ))
    except Exception:
        return []
    return pairs


def run_benchmark(live: bool, base_url: str, workspace: str = "default") -> Dict[str, Any]:
    live_pairs = _fetch_live_pairs(base_url, workspace) if live else []
    pairs = live_pairs if len(live_pairs) >= 4 else REFERENCE_PAIRS
    source = "live_workspace_traces" if len(live_pairs) >= 4 else "reference_calibration_dataset"

    kappa, agree_pct = cohens_kappa(pairs)
    hs = [h for _, h, _ in pairs]
    js = [j for _, _, j in pairs]
    mae = sum(abs(h - j) for h, j in zip(hs, js)) / len(pairs)

    return {
        "benchmark": "judge_human_alignment",
        "mode": "live" if live else "dry_run",
        "data_source": source,
        "paired_samples": len(pairs),
        "cohens_kappa": kappa,
        "percent_agreement": agree_pct,
        "spearman_rho": spearman_rho(hs, js),
        "mae": round(mae, 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark Human-vs-Judge Cohen's Kappa alignment.")
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--base-url", default="http://localhost:5173/api")
    args = parser.parse_args()
    print(json.dumps(run_benchmark(live=args.live, base_url=args.base_url), indent=2))


if __name__ == "__main__":
    main()
