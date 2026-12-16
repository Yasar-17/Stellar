"""CI/CD Regression Gate CLI (``stellar-gate`` / ``opik gate``)."""

from __future__ import annotations

import json
import math
import os
import sys
from dataclasses import dataclass
from typing import Any, Dict, List, Optional
import urllib.error
import urllib.parse
import urllib.request

import click


@dataclass
class GateMetrics:
    name: str
    mean_score: float
    p95_latency_ms: float
    total_cost_usd: float
    sample_count: int
    experiment_id: Optional[str] = None
    dataset_id: Optional[str] = None


@dataclass
class GateCheckResult:
    passed: bool
    candidate: GateMetrics
    baseline: Optional[GateMetrics]
    failures: List[str]
    compare_url: str


def percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = (pct / 100.0) * (len(ordered) - 1)
    lo = math.floor(idx)
    hi = math.ceil(idx)
    if lo == hi:
        return float(ordered[lo])
    return float(ordered[lo] + (ordered[hi] - ordered[lo]) * (idx - lo))


def _api_request(
    base_url: str,
    path: str,
    api_key: Optional[str] = None,
    workspace: str = "default",
    method: str = "GET",
    payload: Optional[Dict[str, Any]] = None,
) -> Any:
    url = base_url.rstrip("/") + path
    headers: Dict[str, str] = {
        "Content-Type": "application/json",
        "Comet-Workspace": workspace,
    }
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        return json.loads(raw) if raw.strip() else {}


def _extract_metrics_from_items(
    name: str,
    items: List[Dict[str, Any]],
    score_name: Optional[str] = None,
    experiment_id: Optional[str] = None,
    dataset_id: Optional[str] = None,
) -> GateMetrics:
    scores: List[float] = []
    latencies: List[float] = []
    total_cost = 0.0

    for item in items:
        dur = item.get("duration")
        if dur is not None:
            latencies.append(float(dur))
        cost = item.get("total_estimated_cost")
        if cost is not None:
            total_cost += float(cost)

        fb_scores = item.get("feedback_scores") or []
        if not fb_scores and isinstance(item.get("trace"), dict):
            trace_obj = item["trace"]
            if trace_obj.get("duration") is not None:
                latencies.append(float(trace_obj["duration"]))
            if trace_obj.get("total_estimated_cost") is not None:
                total_cost += float(trace_obj["total_estimated_cost"])
            fb_scores = trace_obj.get("feedback_scores") or []

        matching = [
            float(s["value"])
            for s in fb_scores
            if "value" in s and (not score_name or s.get("name") == score_name)
        ]
        if matching:
            scores.append(sum(matching) / len(matching))

    mean_score = sum(scores) / len(scores) if scores else 0.0
    p95_latency = percentile(latencies, 95.0)
    return GateMetrics(
        name=name,
        mean_score=round(mean_score, 4),
        p95_latency_ms=round(p95_latency, 2),
        total_cost_usd=round(total_cost, 6),
        sample_count=len(items),
        experiment_id=experiment_id,
        dataset_id=dataset_id,
    )


def fetch_experiment_metrics(
    base_url: str,
    experiment_id: str,
    api_key: Optional[str],
    workspace: str,
    score_name: Optional[str],
) -> GateMetrics:
    exp = _api_request(
        base_url,
        f"/v1/private/experiments/{urllib.parse.quote(experiment_id)}",
        api_key=api_key,
        workspace=workspace,
    )
    items_resp = _api_request(
        base_url,
        f"/v1/private/experiments/items/stream",
        api_key=api_key,
        workspace=workspace,
        method="POST",
        payload={"experiment_name": exp.get("name"), "limit": 500},
    )
    if isinstance(items_resp, dict) and "content" in items_resp:
        items = items_resp["content"]
    elif isinstance(items_resp, list):
        items = items_resp
    else:
        items = []

    metrics = _extract_metrics_from_items(
        name=exp.get("name") or experiment_id,
        items=items,
        score_name=score_name,
        experiment_id=experiment_id,
        dataset_id=exp.get("dataset_id"),
    )
    if metrics.mean_score == 0.0 and exp.get("feedback_scores"):
        fb = [
            float(s["value"])
            for s in exp["feedback_scores"]
            if "value" in s and (not score_name or s.get("name") == score_name)
        ]
        if fb:
            metrics.mean_score = round(sum(fb) / len(fb), 4)
    if metrics.total_cost_usd == 0.0 and exp.get("total_estimated_cost") is not None:
        metrics.total_cost_usd = round(float(exp["total_estimated_cost"]), 6)
    return metrics


def evaluate_gate(
    candidate: GateMetrics,
    baseline: Optional[GateMetrics],
    min_score: Optional[float],
    max_p95_latency_ms: Optional[float],
    max_cost_delta_pct: Optional[float],
    ui_base_url: str,
    workspace: str,
) -> GateCheckResult:
    failures: List[str] = []

    if min_score is not None and candidate.mean_score < min_score:
        failures.append(
            f"Mean score {candidate.mean_score:.4f} is below min threshold {min_score:.4f}"
        )

    if (
        max_p95_latency_ms is not None
        and candidate.p95_latency_ms > max_p95_latency_ms
    ):
        failures.append(
            f"P95 latency {candidate.p95_latency_ms:.1f}ms exceeds {max_p95_latency_ms:.1f}ms"
        )

    if max_cost_delta_pct is not None and baseline and baseline.total_cost_usd > 0:
        cost_delta_pct = (
            (candidate.total_cost_usd - baseline.total_cost_usd)
            / baseline.total_cost_usd
        ) * 100.0
        if cost_delta_pct > max_cost_delta_pct:
            failures.append(
                f"Cost delta +{cost_delta_pct:.1f}% exceeds max +{max_cost_delta_pct:.1f}%"
            )

    compare_url = f"{ui_base_url.rstrip('/')}/{workspace}/experiments"
    if candidate.dataset_id and candidate.experiment_id:
        exp_ids = [candidate.experiment_id]
        if baseline and baseline.experiment_id:
            exp_ids.append(baseline.experiment_id)
        compare_url = (
            f"{ui_base_url.rstrip('/')}/{workspace}/datasets/{candidate.dataset_id}"
            f"/compare?experiments={urllib.parse.quote(json.dumps(exp_ids))}"
        )

    return GateCheckResult(
        passed=len(failures) == 0,
        candidate=candidate,
        baseline=baseline,
        failures=failures,
        compare_url=compare_url,
    )


def render_markdown_summary(
    result: GateCheckResult,
    min_score: Optional[float],
    max_p95_latency_ms: Optional[float],
    max_cost_delta_pct: Optional[float],
) -> str:
    status_badge = "✅ PASSED" if result.passed else "❌ FAILED"
    c = result.candidate
    b = result.baseline

    cost_delta = "N/A"
    if b and b.total_cost_usd > 0:
        delta = ((c.total_cost_usd - b.total_cost_usd) / b.total_cost_usd) * 100.0
        cost_delta = f"{delta:+.1f}%"

    lines = [
        f"## Stellar Eval Quality Gate — {status_badge}",
        "",
        f"**Experiment:** `{c.name}` ({c.sample_count} samples)  ",
        f"**Compare in Stellar:** [{result.compare_url}]({result.compare_url})",
        "",
        "| Metric | Candidate | Baseline | Threshold | Status |",
        "| --- | ---: | ---: | ---: | :---: |",
        f"| Mean Eval Score | `{c.mean_score:.4f}` | `{b.mean_score:.4f}`" if b else f"| Mean Eval Score | `{c.mean_score:.4f}` | `—`",
    ]
    score_ok = min_score is None or c.mean_score >= min_score
    lines[-1] += f" | `>= {min_score:.2f}` | {'PASS' if score_ok else 'FAIL'} |" if min_score is not None else " | `—` | PASS |"

    lat_ok = max_p95_latency_ms is None or c.p95_latency_ms <= max_p95_latency_ms
    base_lat = f"`{b.p95_latency_ms:.1f} ms`" if b else "`—`"
    lat_thresh = f"`<= {max_p95_latency_ms:.0f} ms`" if max_p95_latency_ms is not None else "`—`"
    lines.append(
        f"| P95 Latency | `{c.p95_latency_ms:.1f} ms` | {base_lat} | {lat_thresh} | {'PASS' if lat_ok else 'FAIL'} |"
    )

    cost_ok = True
    if max_cost_delta_pct is not None and b and b.total_cost_usd > 0:
        delta_val = ((c.total_cost_usd - b.total_cost_usd) / b.total_cost_usd) * 100.0
        cost_ok = delta_val <= max_cost_delta_pct
    base_cost = f"`${b.total_cost_usd:.4f}`" if b else "`—`"
    cost_thresh = f"`<= +{max_cost_delta_pct:.1f}%`" if max_cost_delta_pct is not None else "`—`"
    lines.append(
        f"| Estimated Cost | `${c.total_cost_usd:.4f}` ({cost_delta}) | {base_cost} | {cost_thresh} | {'PASS' if cost_ok else 'FAIL'} |"
    )

    if result.failures:
        lines.append("")
        lines.append("### Regression Failures")
        for failure in result.failures:
            lines.append(f"- {failure}")

    return "\n".join(lines) + "\n"


@click.command(name="gate")
@click.option("--base-url", default="http://localhost:5173/api", show_default=True, help="Stellar API base URL.")
@click.option("--ui-base-url", default="http://localhost:5173", show_default=True, help="Stellar UI base URL for deep links.")
@click.option("--workspace", default="default", show_default=True, help="Workspace name.")
@click.option("--api-key", default=lambda: os.environ.get("OPIK_API_KEY"), help="Stellar API key (stl_...).")
@click.option("--experiment-id", default=None, help="Candidate experiment UUID to evaluate.")
@click.option("--baseline-experiment-id", default=None, help="Optional baseline experiment UUID for cost/score delta.")
@click.option("--suite-id", default=None, help="Optional TestSuite/Dataset UUID to trigger or resolve latest experiment.")
@click.option("--score-name", default=None, help="Feedback score metric name to gate on (averages all if omitted).")
@click.option("--min-score", type=float, default=None, help="Minimum required mean evaluation score.")
@click.option("--max-p95-latency-ms", type=float, default=None, help="Maximum allowed P95 latency in milliseconds.")
@click.option("--max-cost-delta-pct", type=float, default=None, help="Maximum allowed cost increase percentage vs baseline.")
@click.option("--input-json", type=click.Path(exists=True), default=None, help="Optional local JSON evaluation report instead of live API.")
@click.option("--markdown-out", type=click.Path(), default=None, help="Write GitHub PR Markdown table to file.")
@click.option("--dry-run", is_flag=True, help="Run synthetic verification workload locally without requiring remote data.")
def gate(
    base_url: str,
    ui_base_url: str,
    workspace: str,
    api_key: Optional[str],
    experiment_id: Optional[str],
    baseline_experiment_id: Optional[str],
    suite_id: Optional[str],
    score_name: Optional[str],
    min_score: Optional[float],
    max_p95_latency_ms: Optional[float],
    max_cost_delta_pct: Optional[float],
    input_json: Optional[str],
    markdown_out: Optional[str],
    dry_run: bool,
) -> None:
    """Run CI/CD evaluation regression gate against Stellar."""
    baseline_metrics: Optional[GateMetrics] = None

    if dry_run:
        candidate_metrics = GateMetrics(
            name="pr-candidate-dry-run",
            mean_score=0.91,
            p95_latency_ms=420.0,
            total_cost_usd=0.0124,
            sample_count=25,
            experiment_id="exp-candidate-demo",
            dataset_id="ds-demo",
        )
        baseline_metrics = GateMetrics(
            name="main-baseline-dry-run",
            mean_score=0.89,
            p95_latency_ms=450.0,
            total_cost_usd=0.0120,
            sample_count=25,
            experiment_id="exp-baseline-demo",
            dataset_id="ds-demo",
        )
    elif input_json:
        with open(input_json, "r", encoding="utf-8") as f:
            payload = json.load(f)
        candidate_metrics = _extract_metrics_from_items(
            name=payload.get("name", "local-candidate"),
            items=payload.get("items", []),
            score_name=score_name,
            experiment_id=payload.get("experiment_id"),
            dataset_id=payload.get("dataset_id"),
        )
        if "baseline_items" in payload:
            baseline_metrics = _extract_metrics_from_items(
                name=payload.get("baseline_name", "local-baseline"),
                items=payload.get("baseline_items", []),
                score_name=score_name,
                experiment_id=payload.get("baseline_experiment_id"),
                dataset_id=payload.get("dataset_id"),
            )
    else:
        target_exp_id = experiment_id
        if not target_exp_id and suite_id:
            resp = _api_request(
                base_url,
                f"/v1/private/experiments?datasetId={urllib.parse.quote(suite_id)}&size=2",
                api_key=api_key,
                workspace=workspace,
            )
            content = resp.get("content") or []
            if content:
                target_exp_id = content[0].get("id")
                if not baseline_experiment_id and len(content) > 1:
                    baseline_experiment_id = content[1].get("id")

        if not target_exp_id:
            raise click.ClickException(
                "Provide --experiment-id, --suite-id, --input-json, or --dry-run"
            )

        candidate_metrics = fetch_experiment_metrics(
            base_url, target_exp_id, api_key, workspace, score_name
        )
        if baseline_experiment_id:
            baseline_metrics = fetch_experiment_metrics(
                base_url, baseline_experiment_id, api_key, workspace, score_name
            )

    result = evaluate_gate(
        candidate=candidate_metrics,
        baseline=baseline_metrics,
        min_score=min_score,
        max_p95_latency_ms=max_p95_latency_ms,
        max_cost_delta_pct=max_cost_delta_pct,
        ui_base_url=ui_base_url,
        workspace=workspace,
    )

    markdown = render_markdown_summary(
        result, min_score, max_p95_latency_ms, max_cost_delta_pct
    )
    click.echo(markdown)

    if markdown_out:
        with open(markdown_out, "w", encoding="utf-8") as f:
            f.write(markdown)

    step_summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if step_summary:
        with open(step_summary, "a", encoding="utf-8") as f:
            f.write(markdown)

    if not result.passed:
        sys.exit(1)
