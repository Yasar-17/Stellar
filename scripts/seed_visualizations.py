#!/usr/bin/env python3
"""Seed rich time-series traces, nested spans, paired experiments, and interactive dashboards for visualization."""

from __future__ import annotations

import argparse
import json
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


def seed_time_series_traces(base_url: str, project_name: str, workspace: str = "default") -> None:
    rng = random.Random(42)
    now = datetime.now(timezone.utc)

    # Check if sample traces already seeded in Default Project
    _, existing, _ = _api(
        base_url,
        "GET",
        f"/v1/private/traces?project_name={urllib.parse.quote(project_name)}&page=1&size=5",
        workspace=workspace,
    )
    if (existing.get("total") or 0) >= 30:
        print(f"[SKIP TRACES] '{project_name}' already has {existing.get('total')} traces.")
        return

    traces_batch: List[Dict[str, Any]] = []
    spans_batch: List[Dict[str, Any]] = []
    scores_batch: List[Dict[str, Any]] = []

    models = [
        ("gpt-4o-mini", "openai", 0.00045, 290, 620),
        ("gpt-4o", "openai", 0.00380, 680, 1450),
        ("claude-3-5-haiku", "anthropic", 0.00085, 340, 810),
    ]
    sample_prompts = [
        ("Summarize Q4 FinOps spend variance across workspaces", "Spend decreased 34% due to Redis semantic caching hitting 42% of repeated FAQ traffic."),
        ("Retrieve authentication flow for local MySQL + BCrypt mode", "LocalAuthService verifies BCrypt hashes against local_users and issues HMAC-SHA256 JWT sessionToken cookies."),
        ("Explain ClickHouse partition layout for trace spans", "Spans store start_time, model, provider, token usage, and estimated cost in ClickHouse analytics tables."),
        ("Draft guardrail regex policy for OpenAI and AWS keys", "Configured LocalGuardrailsEngine with sk-proj and AKIA detectors under redact mode."),
        ("Diagnose p95 latency spike during embedding batch run", "Root cause: oversized chunk batch triggered retry backoff; split chunks into maxEmbedInputs <= 256."),
        ("Compare rag-v1 vs rag-v2 faithfulness evaluation scores", "rag-v2 improved faithfulness by +0.16 (p < 0.01) by adding hybrid BM25 + vector reranking."),
    ]

    # Generate 42 traces distributed smoothly over the last 7 days
    total_traces = 42
    for i in range(total_traces):
        hours_ago = (total_traces - 1 - i) * 3.8 + rng.uniform(0.1, 1.2)
        start_dt = now - timedelta(hours=hours_ago)
        model_name, provider_name, base_cost, min_ms, max_ms = models[i % len(models)]
        dur_ms = rng.randint(min_ms, max_ms)
        end_dt = start_dt + timedelta(milliseconds=dur_ms)
        trace_id = _uuid7(int(start_dt.timestamp() * 1000))
        q, a = sample_prompts[i % len(sample_prompts)]
        is_error = (i % 13 == 11)

        prompt_toks = rng.randint(240, 920)
        comp_toks = rng.randint(85, 340)
        tot_toks = prompt_toks + comp_toks
        cost = round(base_cost * (tot_toks / 500.0), 6)

        trace_obj: Dict[str, Any] = {
            "id": trace_id,
            "project_name": project_name,
            "name": f"rag-assistant-turn-{(i % 6) + 1}",
            "start_time": _iso(start_dt),
            "end_time": _iso(end_dt),
            "input": {"question": q, "top_k": 4},
            "output": {"answer": a, "citations": ["docs/architecture.md", "docs/security.md"]} if not is_error else {"error": "Upstream timeout"},
            "metadata": {"model": model_name, "environment": "lite-demo", "cache_hit": i % 4 == 0},
            "tags": ["sample-viz", model_name, "rag" if i % 2 == 0 else "agent"],
            "thread_id": f"thread-demo-{(i // 3) + 1:02d}",
        }
        if is_error:
            trace_obj["error_info"] = {
                "exception_type": "RateLimitError",
                "message": "Simulated upstream 429 rate limit exceeded during stress window",
                "traceback": "RuntimeError: Upstream provider returned HTTP 429",
            }
        traces_batch.append(trace_obj)

        # Nested 3-step span tree (retrieval -> rerank tool -> LLM generation)
        ret_start = start_dt + timedelta(milliseconds=5)
        ret_end = ret_start + timedelta(milliseconds=max(30, int(dur_ms * 0.22)))
        ret_id = _uuid7(int(ret_start.timestamp() * 1000))

        tool_start = ret_end + timedelta(milliseconds=4)
        tool_end = tool_start + timedelta(milliseconds=max(25, int(dur_ms * 0.16)))
        tool_id = _uuid7(int(tool_start.timestamp() * 1000))

        llm_start = tool_end + timedelta(milliseconds=4)
        llm_end = end_dt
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
                "output": {"documents": ["chunk_12 (score=0.94)", "chunk_04 (score=0.89)"]},
                "metadata": {"index": "stellar-kb-v2"},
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
                "output": {"selected": 2, "top_score": 0.94},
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
                "end_time": _iso(llm_end),
                "input": {"messages": [{"role": "user", "content": q}]},
                "output": {"choices": [{"message": {"role": "assistant", "content": a}}]},
                "usage": {
                    "prompt_tokens": prompt_toks,
                    "completion_tokens": comp_toks,
                    "total_tokens": tot_toks,
                },
                "total_estimated_cost": cost,
                "tags": [provider_name],
            },
        ])

        # Automated judge scores + human SME scores on subset
        faith = round(rng.uniform(0.76, 0.98) if not is_error else 0.35, 2)
        relev = round(rng.uniform(0.80, 0.99) if not is_error else 0.45, 2)
        scores_batch.append({
            "id": trace_id,
            "project_name": project_name,
            "name": "faithfulness",
            "value": faith,
            "source": "online_scoring",
            "reason": "Automated faithfulness check against retrieved chunks",
        })
        scores_batch.append({
            "id": trace_id,
            "project_name": project_name,
            "name": "relevance",
            "value": relev,
            "source": "online_scoring",
            "reason": "Automated answer relevance check",
        })
        if i % 3 == 0:
            scores_batch.append({
                "id": trace_id,
                "project_name": project_name,
                "name": "conciseness",
                "value": round(rng.uniform(0.72, 0.95), 2),
                "source": "ui",
                "author": "admin",
                "reason": "Human SME review score",
            })

    _api(base_url, "POST", "/v1/private/traces/batch", body={"traces": traces_batch}, workspace=workspace)
    _api(base_url, "POST", "/v1/private/spans/batch", body={"spans": spans_batch}, workspace=workspace)
    _api(base_url, "PUT", "/v1/private/traces/feedback-scores", body={"scores": scores_batch}, workspace=workspace)
    print(f"[SEEDED TELEMETRY] '{project_name}': {len(traces_batch)} traces, {len(spans_batch)} nested spans, {len(scores_batch)} feedback scores.")


def seed_paired_experiments(base_url: str, project_id: str, project_name: str, workspace: str = "default") -> None:
    _, ds_resp, _ = _api(
        base_url,
        "GET",
        f"/v1/private/datasets?project_id={project_id}&page=1&size=20",
        workspace=workspace,
    )
    datasets = ds_resp.get("content") or []
    target_ds = next((d for d in datasets if d["name"] == "RAG Grounding & Faithfulness QA"), None)
    if not target_ds:
        print("[SKIP EXPERIMENTS] 'RAG Grounding & Faithfulness QA' dataset not found.")
        return

    ds_id = target_ds["id"]
    _, items_resp, _ = _api(base_url, "GET", f"/v1/private/datasets/{ds_id}/items?page=1&size=20", workspace=workspace)
    ds_items = items_resp.get("content") or []
    if not ds_items:
        print("[SKIP EXPERIMENTS] Dataset has 0 items.")
        return

    _, existing_exps, _ = _api(base_url, "GET", f"/v1/private/experiments?project_id={project_id}&page=1&size=20", workspace=workspace)
    existing_names = {e["name"] for e in (existing_exps.get("content") or [])}

    configs = [
        {
            "name": "rag-v1-baseline-gpt4o-mini",
            "model": "gpt-4o-mini",
            "provider": "openai",
            "base_faithfulness": 0.74,
            "base_relevance": 0.79,
            "base_latency_ms": 480,
            "base_cost": 0.00052,
        },
        {
            "name": "rag-v2-hybrid-rerank-gpt4o",
            "model": "gpt-4o",
            "provider": "openai",
            "base_faithfulness": 0.93,
            "base_relevance": 0.94,
            "base_latency_ms": 820,
            "base_cost": 0.0029,
        },
    ]

    rng = random.Random(99)
    now = datetime.now(timezone.utc)

    for cfg_idx, cfg in enumerate(configs):
        if cfg["name"] in existing_names:
            print(f"[SKIP EXPERIMENT] '{cfg['name']}' already exists.")
            continue

        _, _, hdrs = _api(
            base_url,
            "POST",
            "/v1/private/experiments",
            body={
                "name": cfg["name"],
                "dataset_name": target_ds["name"],
                "project_id": project_id,
                "metadata": {"model": cfg["model"], "strategy": "hybrid-rerank" if cfg_idx == 1 else "dense-only"},
                "tags": ["rag", cfg["model"], "sample-comparison"],
            },
            workspace=workspace,
        )
        loc = hdrs.get("Location") or hdrs.get("location") or ""
        exp_id = loc.rstrip("/").split("/")[-1]

        exp_traces: List[Dict[str, Any]] = []
        exp_spans: List[Dict[str, Any]] = []
        exp_items: List[Dict[str, Any]] = []
        exp_scores: List[Dict[str, Any]] = []

        for idx, ds_item in enumerate(ds_items):
            start_dt = now - timedelta(minutes=(15 - idx) + cfg_idx * 20)
            dur_ms = cfg["base_latency_ms"] + rng.randint(-60, 140)
            end_dt = start_dt + timedelta(milliseconds=dur_ms)
            trace_id = _uuid7(int(start_dt.timestamp() * 1000))
            span_id = _uuid7(int(start_dt.timestamp() * 1000) + 5)

            q = (ds_item.get("data") or {}).get("question", f"Query {idx}")
            expected = (ds_item.get("data") or {}).get("expected_output", "Expected answer")
            answer = expected if (cfg_idx == 1 or idx % 3 != 1) else f"Partial summary: {expected[:60]}..."

            ptoks = rng.randint(320, 620)
            ctoks = rng.randint(90, 210)
            exp_traces.append({
                "id": trace_id,
                "project_name": project_name,
                "name": f"eval-{cfg['name']}",
                "start_time": _iso(start_dt),
                "end_time": _iso(end_dt),
                "input": {"question": q},
                "output": {"answer": answer},
                "tags": ["experiment", cfg["name"]],
            })
            exp_spans.append({
                "id": span_id,
                "trace_id": trace_id,
                "project_name": project_name,
                "name": cfg["model"],
                "type": "llm",
                "model": cfg["model"],
                "provider": cfg["provider"],
                "start_time": _iso(start_dt),
                "end_time": _iso(end_dt),
                "usage": {"prompt_tokens": ptoks, "completion_tokens": ctoks, "total_tokens": ptoks + ctoks},
                "total_estimated_cost": round(cfg["base_cost"] * rng.uniform(0.85, 1.2), 6),
            })
            exp_items.append({
                "experiment_id": exp_id,
                "dataset_item_id": ds_item["id"],
                "trace_id": trace_id,
            })

            f_val = round(min(1.0, max(0.2, cfg["base_faithfulness"] + rng.uniform(-0.08, 0.06))), 2)
            r_val = round(min(1.0, max(0.2, cfg["base_relevance"] + rng.uniform(-0.07, 0.05))), 2)
            exp_scores.append({
                "id": trace_id,
                "project_name": project_name,
                "name": "faithfulness",
                "value": f_val,
                "source": "sdk",
                "reason": f"Eval faithfulness for {cfg['name']}",
            })
            exp_scores.append({
                "id": trace_id,
                "project_name": project_name,
                "name": "relevance",
                "value": r_val,
                "source": "sdk",
                "reason": f"Eval relevance for {cfg['name']}",
            })

        _api(base_url, "POST", "/v1/private/traces/batch", body={"traces": exp_traces}, workspace=workspace)
        _api(base_url, "POST", "/v1/private/spans/batch", body={"spans": exp_spans}, workspace=workspace)
        _api(base_url, "POST", "/v1/private/experiments/items", body={"experiment_items": exp_items}, workspace=workspace)
        _api(base_url, "PUT", "/v1/private/traces/feedback-scores", body={"scores": exp_scores}, workspace=workspace)
        _api(base_url, "POST", "/v1/private/experiments/finish", body={"ids": [exp_id]}, workspace=workspace)
        print(f"[CREATED EXPERIMENT] '{cfg['name']}' (id={exp_id}) with {len(exp_items)} items & scores.")


def seed_dashboards(base_url: str, project_id: str, workspace: str = "default") -> None:
    _, existing, _ = _api(base_url, "GET", "/v1/private/dashboards?page=1&size=50", workspace=workspace)
    existing_names = {d["name"] for d in (existing.get("content") or [])}

    dashboards = [
        {
            "name": "LLM Telemetry, Latency & FinOps",
            "project_id": project_id,
            "type": "multi_project",
            "description": "Live visualizations of trace throughput, latency breakdown, token consumption by model, spend trends, and evaluation scores.",
            "config": {
                "version": 4,
                "sections": [
                    {
                        "id": "sec-kpis",
                        "title": "Core Observability KPIs",
                        "widgets": [
                            {"id": "w-traces", "title": "Total Traces", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "trace_count", "traceFilters": []}},
                            {"id": "w-errors", "title": "Errors", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "error_count", "traceFilters": []}},
                            {"id": "w-p50", "title": "Latency (p50)", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "duration.p50", "traceFilters": []}},
                            {"id": "w-p99", "title": "Latency (p99)", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "duration.p99", "traceFilters": []}},
                            {"id": "w-cost", "title": "Estimated Cost", "type": "project_stats_card", "config": {"source": "traces", "projectId": project_id, "metric": "total_estimated_cost_sum", "traceFilters": []}},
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
                        "title": "Performance, Spend & Quality Graphs",
                        "widgets": [
                            {"id": "w-vol", "title": "Trace Volume Over Time", "type": "project_metrics", "config": {"projectId": project_id, "metricType": "TRACE_COUNT", "chartType": "line", "traceFilters": []}},
                            {"id": "w-dur", "title": "Trace Duration (ms)", "type": "project_metrics", "config": {"projectId": project_id, "metricType": "DURATION", "chartType": "line", "traceFilters": []}},
                            {"id": "w-tok", "title": "Token Usage by Model", "type": "project_metrics", "config": {"projectId": project_id, "metricType": "SPAN_TOKEN_USAGE", "chartType": "bar", "spanFilters": [], "breakdown": {"field": "model"}}},
                            {"id": "w-eval", "title": "Quality Feedback Scores", "type": "project_metrics", "config": {"projectId": project_id, "metricType": "FEEDBACK_SCORES", "chartType": "line", "traceFilters": [], "feedbackScores": []}},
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
            "description": "Radar and bar charts comparing baseline vs. hybrid-rerank RAG experiment runs.",
            "config": {
                "version": 4,
                "sections": [
                    {
                        "id": "sec-exp",
                        "title": "Experiment Feedback Scores",
                        "widgets": [
                            {"id": "w-radar", "title": "Evaluation Radar Profile", "type": "experiments_feedback_scores", "config": {"chartType": "radar", "filters": [], "groups": [], "feedbackScores": []}},
                            {"id": "w-bar", "title": "Score Distribution Across Runs", "type": "experiments_feedback_scores", "config": {"chartType": "bar", "filters": [], "groups": [], "feedbackScores": []}},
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
            print(f"[SKIP DASHBOARD] '{dash['name']}' already exists.")
            continue
        status, _, hdrs = _api(base_url, "POST", "/v1/private/dashboards", body=dash, workspace=workspace)
        loc = hdrs.get("Location") or hdrs.get("location") or ""
        print(f"[CREATED DASHBOARD] '{dash['name']}' (status={status}, id={loc.rstrip('/').split('/')[-1]})")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed traces, spans, experiments, and dashboards for visualization.")
    parser.add_argument("--base-url", default="http://localhost:5173/api")
    parser.add_argument("--workspace", default="default")
    args = parser.parse_args()

    default_project_id = "0190babc-62a0-71d2-832a-0feffa4676eb"
    seed_time_series_traces(args.base_url, "Default Project", args.workspace)
    seed_paired_experiments(args.base_url, default_project_id, "Default Project", args.workspace)
    seed_dashboards(args.base_url, default_project_id, args.workspace)


if __name__ == "__main__":
    main()
