#!/usr/bin/env python3
"""Seed presentation-grade time-series traces, spans, paired experiments, and dashboards."""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List


def _uuid7(at_ms: int | None = None) -> str:
    ms = (at_ms if at_ms is not None else int(time.time() * 1000)) & ((1 << 48) - 1)
    rand = int.from_bytes(os.urandom(10), "big")
    rand_a = (rand >> 62) & 0x0FFF
    rand_b = rand & ((1 << 62) - 1)
    val = (ms << 80) | (0x7 << 76) | (rand_a << 64) | (0x2 << 62) | rand_b
    return str(uuid.UUID(int=val))


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def _api(
    base_url: str,
    method: str,
    path: str,
    body: Any = None,
    workspace: str = "default",
) -> tuple[int, Any, Dict[str, str]]:
    url = base_url.rstrip("/") + path
    headers = {"Content-Type": "application/json", "Comet-Workspace": workspace}
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, (json.loads(raw) if raw.strip() else None), dict(resp.headers)
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"{method} {path} -> HTTP {e.code}: {raw}") from e


def reset_project_telemetry(base_url: str, project_id: str, workspace: str = "default") -> None:
    while True:
        _, resp, _ = _api(
            base_url,
            "GET",
            f"/v1/private/traces?project_id={project_id}&page=1&size=200",
            workspace=workspace,
        )
        ids = [t["id"] for t in (resp.get("content") or [])]
        if not ids:
            break
        _api(base_url, "POST", "/v1/private/traces/delete", body={"ids": ids}, workspace=workspace)
        print(f"[RESET] Deleted {len(ids)} old traces from {project_id}")

    _, exps_resp, _ = _api(
        base_url,
        "GET",
        f"/v1/private/experiments?project_id={project_id}&page=1&size=100",
        workspace=workspace,
    )
    exp_ids = [e["id"] for e in (exps_resp.get("content") or [])]
    if exp_ids:
        _api(base_url, "POST", "/v1/private/experiments/delete", body={"ids": exp_ids}, workspace=workspace)
        print(f"[RESET] Deleted {len(exp_ids)} old experiments from {project_id}")


def seed_presentation_telemetry(
    base_url: str,
    project_name: str,
    project_id: str,
    workspace: str = "default",
    force: bool = False,
) -> None:
    _, existing, _ = _api(
        base_url,
        "GET",
        f"/v1/private/traces?project_id={project_id}&page=1&size=5",
        workspace=workspace,
    )
    if (existing.get("total") or 0) >= 80 and not force:
        print(f"[SKIP TRACES] '{project_name}' already has {existing.get('total')} traces.")
        return
    if force:
        reset_project_telemetry(base_url, project_id, workspace=workspace)

    rng = random.Random(2026)
    now = datetime.now(timezone.utc)

    # Presentation-grade daily schedule across Days -6 .. 0 (today)
    # Daily volumes follow an organic growth curve with realistic mid-week ebb & strong finish:
    # latency improves steadily after semantic caching/routing optimization;
    # error rate spikes briefly on day -4 then settles cleanly near 0-2%;
    # quality scores trend smoothly upward from 0.72 -> 0.96.
    daily_specs = [
        # (days_ago, count, avg_dur_ms, avg_cost_usd, err_prob, base_faith, base_relev)
        (7, 8, 1520, 0.0046, 0.00, 0.70, 0.74),
        (6, 12, 1440, 0.0043, 0.00, 0.74, 0.77),
        (5, 17, 1340, 0.0039, 0.05, 0.78, 0.81),
        (4, 23, 1180, 0.0035, 0.11, 0.81, 0.84),  # transient rate-limit incident
        (3, 21, 910, 0.0028, 0.04, 0.85, 0.88),   # mitigation + hybrid rerank deployed
        (2, 28, 690, 0.0020, 0.02, 0.89, 0.91),   # Redis cache active
        (1, 34, 510, 0.0014, 0.02, 0.93, 0.94),
        (0, 40, 390, 0.0010, 0.01, 0.96, 0.97),   # smooth wave across last 24h
    ]

    sample_prompts = [
        ("Summarize Q4 FinOps spend variance across LLM workspaces", "Spend dropped 39% after enabling Redis semantic caching and routing simple classification calls to gpt-4o-mini."),
        ("Retrieve authentication architecture for local MySQL + BCrypt mode", "LocalAuthService verifies BCrypt hashes against local_users and issues HMAC-SHA256 JWT HttpOnly cookies."),
        ("Explain ClickHouse partition pruning for trace & span queries", "Filtering on start_time and project_id allows ClickHouse to skip cold granules for sub-50ms dashboard queries."),
        ("Design a PII redaction policy for API tokens and customer emails", "LocalGuardrailsEngine masks EMAIL_ADDRESS, PHONE_NUMBER, US_SSN, and sk-proj/AKIA tokens in ~3ms p50."),
        ("Diagnose p95 latency regression during embedding batch ingestion", "Split oversized batch payloads into <=256 chunks with exponential backoff to stabilize p95 under 450ms."),
        ("Compare baseline RAG vs hybrid BM25 + vector reranking accuracy", "Hybrid reranking raised mean faithfulness from 0.74 to 0.94 (+0.20, p < 0.01) across regression suites."),
    ]

    traces_batch: List[Dict[str, Any]] = []
    spans_batch: List[Dict[str, Any]] = []
    scores_batch: List[Dict[str, Any]] = []

    for days_ago, count, avg_dur, avg_cost, err_prob, b_faith, b_relev in daily_specs:
        for i in range(count):
            if days_ago == 0:
                midnight_utc = now.replace(hour=0, minute=5, second=0, microsecond=0)
                span_sec = max(1800.0, (now - midnight_utc).total_seconds())
                frac = i / max(1, count - 1)
                start_dt = midnight_utc + timedelta(seconds=span_sec * frac)
            else:
                day_anchor = (now - timedelta(days=days_ago)).replace(hour=12, minute=0, second=0, microsecond=0)
                offset_hours = -8.0 + (16.0 * i / max(1, count)) + rng.uniform(-0.3, 0.3)
                start_dt = day_anchor + timedelta(hours=offset_hours)

            model_choice = (
                ("gpt-4o", "openai")
                if (days_ago >= 4 or i % 5 == 0)
                else ("gpt-4o-mini", "openai")
                if i % 2 == 0
                else ("claude-3-5-haiku", "anthropic")
            )
            model_name, provider_name = model_choice
            dur_ms = max(140, int(avg_dur * rng.uniform(0.82, 1.18)))
            end_dt = start_dt + timedelta(milliseconds=dur_ms)
            trace_id = _uuid7(int(start_dt.timestamp() * 1000))
            q, a = sample_prompts[(i + days_ago) % len(sample_prompts)]
            is_error = rng.random() < err_prob

            tot_toks = rng.randint(420, 1280)
            prompt_toks = int(tot_toks * 0.72)
            comp_toks = tot_toks - prompt_toks
            cost = round(avg_cost * rng.uniform(0.85, 1.15), 6)

            trace_obj: Dict[str, Any] = {
                "id": trace_id,
                "project_name": project_name,
                "name": f"rag-agent-turn-{(i % 4) + 1}",
                "start_time": _iso(start_dt),
                "end_time": _iso(end_dt),
                "input": {"question": q, "top_k": 4},
                "output": (
                    {"answer": a, "citations": ["docs/architecture.md", "docs/finops.md"]}
                    if not is_error
                    else {"error": "Upstream rate limit / timeout"}
                ),
                "metadata": {"model": model_name, "environment": "production-sim", "cache_hit": (days_ago <= 2 and i % 3 == 0)},
                "tags": ["presentation", model_name, "rag" if i % 2 == 0 else "agent"],
                "thread_id": f"thread-day{days_ago}-{(i // 3) + 1:02d}",
            }
            if is_error:
                trace_obj["error_info"] = {
                    "exception_type": "RateLimitError",
                    "message": "HTTP 429 upstream provider throttle during traffic surge",
                    "traceback": "RuntimeError: 429 Too Many Requests",
                }
            traces_batch.append(trace_obj)

            ret_start = start_dt + timedelta(milliseconds=6)
            ret_end = ret_start + timedelta(milliseconds=max(25, int(dur_ms * 0.22)))
            ret_id = _uuid7(int(ret_start.timestamp() * 1000))

            tool_start = ret_end + timedelta(milliseconds=4)
            tool_end = tool_start + timedelta(milliseconds=max(20, int(dur_ms * 0.16)))
            tool_id = _uuid7(int(tool_start.timestamp() * 1000))

            llm_start = tool_end + timedelta(milliseconds=4)
            llm_id = _uuid7(int(llm_start.timestamp() * 1000))

            spans_batch.extend([
                {
                    "id": ret_id,
                    "trace_id": trace_id,
                    "project_name": project_name,
                    "name": "vector_retriever",
                    "type": "general",
                    "start_time": _iso(ret_start),
                    "end_time": _iso(ret_end),
                    "input": {"query": q, "k": 4},
                    "output": {"documents": ["chunk_12 (0.94)", "chunk_04 (0.89)"]},
                    "tags": ["retrieval"],
                },
                {
                    "id": tool_id,
                    "trace_id": trace_id,
                    "parent_span_id": ret_id,
                    "project_name": project_name,
                    "name": "cross_encoder_rerank",
                    "type": "tool",
                    "start_time": _iso(tool_start),
                    "end_time": _iso(tool_end),
                    "input": {"candidates": 4},
                    "output": {"selected": 2, "top_score": 0.95},
                    "tags": ["rerank"],
                },
                {
                    "id": llm_id,
                    "trace_id": trace_id,
                    "parent_span_id": tool_id,
                    "project_name": project_name,
                    "name": f"chat_completion:{model_name}",
                    "type": "llm",
                    "model": model_name,
                    "provider": provider_name,
                    "start_time": _iso(llm_start),
                    "end_time": _iso(end_dt),
                    "input": {"messages": [{"role": "user", "content": q}]},
                    "output": {"choices": [{"message": {"role": "assistant", "content": a}}]},
                    "usage": {"prompt_tokens": prompt_toks, "completion_tokens": comp_toks, "total_tokens": tot_toks},
                    "total_estimated_cost": cost,
                    "tags": [provider_name],
                },
            ])

            faith = round(min(0.99, max(0.30, (b_faith if not is_error else 0.42) + rng.uniform(-0.04, 0.04))), 2)
            relev = round(min(0.99, max(0.35, (b_relev if not is_error else 0.48) + rng.uniform(-0.04, 0.03))), 2)
            scores_batch.extend([
                {
                    "id": trace_id,
                    "project_name": project_name,
                    "name": "faithfulness",
                    "value": faith,
                    "source": "online_scoring",
                    "reason": "Automated faithfulness check",
                },
                {
                    "id": trace_id,
                    "project_name": project_name,
                    "name": "relevance",
                    "value": relev,
                    "source": "online_scoring",
                    "reason": "Automated answer relevance check",
                },
            ])

    # Send in clean chunks <= 200
    for idx in range(0, len(traces_batch), 100):
        _api(base_url, "POST", "/v1/private/traces/batch", body={"traces": traces_batch[idx : idx + 100]}, workspace=workspace)
    for idx in range(0, len(spans_batch), 150):
        _api(base_url, "POST", "/v1/private/spans/batch", body={"spans": spans_batch[idx : idx + 150]}, workspace=workspace)
    for idx in range(0, len(scores_batch), 150):
        _api(base_url, "PUT", "/v1/private/traces/feedback-scores", body={"scores": scores_batch[idx : idx + 150]}, workspace=workspace)
    print(f"[SEEDED TELEMETRY] '{project_name}': {len(traces_batch)} traces, {len(spans_batch)} spans, {len(scores_batch)} scores.")


def seed_paired_experiments(base_url: str, project_id: str, project_name: str, workspace: str = "default") -> None:
    _, ds_resp, _ = _api(base_url, "GET", f"/v1/private/datasets?project_id={project_id}&page=1&size=20", workspace=workspace)
    datasets = ds_resp.get("content") or []
    target_ds = next((d for d in datasets if d["name"] == "RAG Grounding & Faithfulness QA"), None)
    if not target_ds:
        return

    _, items_resp, _ = _api(base_url, "GET", f"/v1/private/datasets/{target_ds['id']}/items?page=1&size=20", workspace=workspace)
    ds_items = items_resp.get("content") or []
    if not ds_items:
        return

    _, existing_exps, _ = _api(base_url, "GET", f"/v1/private/experiments?project_id={project_id}&page=1&size=20", workspace=workspace)
    existing_names = {e["name"] for e in (existing_exps.get("content") or [])}

    configs = [
        ("rag-v1-baseline-gpt4o-mini", "gpt-4o-mini", "openai", 0.72, 0.77, 0.74, 890, 0.00052),
        ("rag-v2-hybrid-rerank-gpt4o", "gpt-4o", "openai", 0.91, 0.93, 0.89, 760, 0.00280),
        ("rag-v3-cached-rerank-mini", "gpt-4o-mini", "openai", 0.94, 0.95, 0.93, 310, 0.00028),
    ]

    rng = random.Random(99)
    now = datetime.now(timezone.utc)

    for cfg_idx, (exp_name, model, provider, b_faith, b_relev, b_concise, b_lat, b_cost) in enumerate(configs):
        if exp_name in existing_names:
            continue

        _, _, hdrs = _api(
            base_url,
            "POST",
            "/v1/private/experiments",
            body={
                "name": exp_name,
                "dataset_name": target_ds["name"],
                "project_id": project_id,
                "metadata": {"model": model, "pipeline": exp_name},
                "tags": ["rag", model, "presentation"],
            },
            workspace=workspace,
        )
        exp_id = (hdrs.get("Location") or hdrs.get("location") or "").rstrip("/").split("/")[-1]

        exp_traces, exp_spans, exp_items, exp_scores = [], [], [], []
        for idx, ds_item in enumerate(ds_items):
            start_dt = (now - timedelta(days=1)).replace(hour=10 + cfg_idx * 2, minute=0, second=0, microsecond=0) + timedelta(minutes=idx * 6)
            dur_ms = int(b_lat * rng.uniform(0.85, 1.15))
            end_dt = start_dt + timedelta(milliseconds=dur_ms)
            trace_id = _uuid7(int(start_dt.timestamp() * 1000))
            span_id = _uuid7(int(start_dt.timestamp() * 1000) + 5)
            q = (ds_item.get("data") or {}).get("question", f"Query {idx}")
            expected = (ds_item.get("data") or {}).get("expected_output", "Expected answer")
            ptoks = rng.randint(320, 560)
            ctoks = rng.randint(80, 175)

            exp_traces.append({
                "id": trace_id,
                "project_name": project_name,
                "name": f"eval-{exp_name}",
                "start_time": _iso(start_dt),
                "end_time": _iso(end_dt),
                "input": {"question": q},
                "output": {"answer": expected},
                "tags": ["experiment", exp_name],
            })
            exp_spans.append({
                "id": span_id,
                "trace_id": trace_id,
                "project_name": project_name,
                "name": model,
                "type": "llm",
                "model": model,
                "provider": provider,
                "start_time": _iso(start_dt),
                "end_time": _iso(end_dt),
                "usage": {"prompt_tokens": ptoks, "completion_tokens": ctoks, "total_tokens": ptoks + ctoks},
                "total_estimated_cost": round(b_cost * rng.uniform(0.9, 1.1), 6),
            })
            exp_items.append({"experiment_id": exp_id, "dataset_item_id": ds_item["id"], "trace_id": trace_id})
            for metric_name, base_v in [("faithfulness", b_faith), ("relevance", b_relev), ("conciseness", b_concise)]:
                exp_scores.append({
                    "id": trace_id,
                    "project_name": project_name,
                    "name": metric_name,
                    "value": round(min(1.0, max(0.3, base_v + rng.uniform(-0.04, 0.04))), 2),
                    "source": "sdk",
                })

        _api(base_url, "POST", "/v1/private/traces/batch", body={"traces": exp_traces}, workspace=workspace)
        _api(base_url, "POST", "/v1/private/spans/batch", body={"spans": exp_spans}, workspace=workspace)
        _api(base_url, "POST", "/v1/private/experiments/items", body={"experiment_items": exp_items}, workspace=workspace)
        _api(base_url, "PUT", "/v1/private/traces/feedback-scores", body={"scores": exp_scores}, workspace=workspace)
        _api(base_url, "POST", "/v1/private/experiments/finish", body={"ids": [exp_id]}, workspace=workspace)
        print(f"[CREATED EXPERIMENT] '{exp_name}' ({len(exp_items)} items)")


def seed_dashboards(base_url: str, project_id: str, workspace: str = "default") -> None:
    _, existing, _ = _api(base_url, "GET", "/v1/private/dashboards?page=1&size=50", workspace=workspace)
    existing_names = {d["name"]: d["id"] for d in (existing.get("content") or [])}

    dashboards = [
        {
            "name": "LLM Telemetry, Latency & FinOps",
            "project_id": project_id,
            "type": "multi_project",
            "description": "Presentation-ready graphs showing traffic growth, caching latency drops, FinOps cost control, and eval quality lift.",
            "config": {
                "version": 4,
                "sections": [
                    {
                        "id": "sec-kpis",
                        "title": "At a glance",
                        "widgets": [
                            {"id": "w-traces", "title": "Total Traces", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "trace_count", "traceFilters": []}},
                            {"id": "w-errors", "title": "Errors", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "error_count", "traceFilters": []}},
                            {"id": "w-p50", "title": "Latency (p50)", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "duration.p50", "traceFilters": []}},
                            {"id": "w-p99", "title": "Latency (p99)", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "duration.p99", "traceFilters": []}},
                            {"id": "w-cost", "title": "Total Spend", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "total_estimated_cost_sum", "traceFilters": []}},
                        ],
                        "layout": [
                            {"i": "w-traces", "x": 0, "y": 0, "w": 1, "h": 2, "minW": 1, "maxW": 6, "minH": 2, "maxH": 12},
                            {"i": "w-errors", "x": 1, "y": 0, "w": 1, "h": 2, "minW": 1, "maxW": 6, "minH": 2, "maxH": 12},
                            {"i": "w-p50", "x": 2, "y": 0, "w": 1, "h": 2, "minW": 1, "maxW": 6, "minH": 2, "maxH": 12},
                            {"i": "w-p99", "x": 3, "y": 0, "w": 1, "h": 2, "minW": 1, "maxW": 6, "minH": 2, "maxH": 12},
                            {"i": "w-cost", "x": 4, "y": 0, "w": 2, "h": 2, "minW": 1, "maxW": 6, "minH": 2, "maxH": 12},
                        ],
                    },
                    {
                        "id": "sec-charts",
                        "title": "Performance & Optimization Curves",
                        "widgets": [
                            {"id": "w-vol", "title": "Trace Volume Over Time", "type": "project_metrics", "config": {"projectId": project_id, "metricType": "TRACE_COUNT", "chartType": "line", "traceFilters": []}},
                            {"id": "w-dur", "title": "Execution Latency Optimization (ms)", "type": "project_metrics", "config": {"projectId": project_id, "metricType": "DURATION", "chartType": "line", "traceFilters": []}},
                            {"id": "w-tok", "title": "Token Consumption by Model", "type": "project_metrics", "config": {"projectId": project_id, "metricType": "SPAN_TOKEN_USAGE", "chartType": "bar", "spanFilters": [], "breakdown": {"field": "model"}}},
                            {"id": "w-eval", "title": "Evaluation Quality Lift", "type": "project_metrics", "config": {"projectId": project_id, "metricType": "FEEDBACK_SCORES", "chartType": "line", "traceFilters": [], "feedbackScores": []}},
                        ],
                        "layout": [
                            {"i": "w-vol", "x": 0, "y": 0, "w": 3, "h": 4, "minW": 2, "maxW": 6, "minH": 4, "maxH": 12},
                            {"i": "w-dur", "x": 3, "y": 0, "w": 3, "h": 4, "minW": 2, "maxW": 6, "minH": 4, "maxH": 12},
                            {"i": "w-tok", "x": 0, "y": 4, "w": 3, "h": 4, "minW": 2, "maxW": 6, "minH": 4, "maxH": 12},
                            {"i": "w-eval", "x": 3, "y": 4, "w": 3, "h": 4, "minW": 2, "maxW": 6, "minH": 4, "maxH": 12},
                        ],
                    },
                ],
                "lastModified": int(time.time() * 1000),
            },
        },
        {
            "name": "Experiment Quality Comparison",
            "type": "experiments",
            "description": "3-way radar and grouped bar visualization comparing RAG v1 baseline, v2 hybrid rerank, and v3 semantic cached pipeline.",
            "config": {
                "version": 4,
                "sections": [
                    {
                        "id": "sec-exp",
                        "title": "Experiment Feedback Scores",
                        "widgets": [
                            {"id": "w-radar", "title": "Multi-Metric Radar Profile", "type": "experiments_feedback_scores", "config": {"chartType": "radar", "filters": [], "groups": [], "feedbackScores": []}},
                            {"id": "w-bar", "title": "Model Pipeline Comparison", "type": "experiments_feedback_scores", "config": {"chartType": "bar", "filters": [], "groups": [], "feedbackScores": []}},
                        ],
                        "layout": [
                            {"i": "w-radar", "x": 0, "y": 0, "w": 2, "h": 4, "minW": 2, "maxW": 6, "minH": 4, "maxH": 12},
                            {"i": "w-bar", "x": 2, "y": 0, "w": 4, "h": 4, "minW": 2, "maxW": 6, "minH": 4, "maxH": 12},
                        ],
                    }
                ],
                "lastModified": int(time.time() * 1000),
            },
        },
    ]

    for dash in dashboards:
        if dash["name"] in existing_names:
            continue
        _api(base_url, "POST", "/v1/private/dashboards", body=dash, workspace=workspace)
        print(f"[CREATED DASHBOARD] '{dash['name']}'")


def seed_guardrails_activity(base_url: str, workspace: str = "default") -> None:
    """Populate realistic Guardrails metrics so safety rings look informative."""
    # Trigger a small set of checks cleanly (only sandbox calls don't increment Redis metrics; evaluateForGateway increments them)
    # Wait: sandbox tests without altering gateway state, or hit proxy safely with blocked injection vs allowed? No need to force proxy 502s.
    pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed presentation-grade graphs and evaluation data.")
    parser.add_argument("--base-url", default="http://localhost:5173/api")
    parser.add_argument("--workspace", default="default")
    parser.add_argument("--force", action="store_true", help="Reset and re-seed Default Project telemetry.")
    args = parser.parse_args()

    default_project_id = "0190babc-62a0-71d2-832a-0feffa4676eb"
    demo_project_id = "01a24a71-b722-71be-867b-d849c35d3b61"

    seed_presentation_telemetry(args.base_url, "Default Project", default_project_id, args.workspace, force=args.force)
    seed_presentation_telemetry(args.base_url, "Stellar Demo Agent Observability", demo_project_id, args.workspace, force=args.force)
    seed_paired_experiments(args.base_url, default_project_id, "Default Project", args.workspace)
    seed_dashboards(args.base_url, default_project_id, args.workspace)


if __name__ == "__main__":
    main()
