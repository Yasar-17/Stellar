# Stellar — Reproducible FYP Evaluation Report

- **Generated:** `2026-12-07T17:46:14Z`
- **Mode:** `live`

## 1. Active Guardrails Detection Performance

| Metric | Value |
| --- | ---: |
| Samples Evaluated | `20` |
| Precision | `1.0000` |
| Recall | `0.8333` |
| F1-Score | `0.9091` |
| Accuracy | `0.9000` |
| P50 Latency Overhead | `3.004 ms` |
| P95 Latency Overhead | `7.606 ms` |

## 2. Redis Semantic Cache & Cost Savings

| Metric | Value |
| --- | ---: |
| Workload Requests | `20` |
| Exact Hits / Semantic Hits / Misses | `2 / 6 / 12` |
| Combined Cache Hit Rate | `40.00%` |
| Cost Reduction | `39.13%` (`$0.0552` -> `$0.0336`) |
| End-to-End Latency Reduction | `39.44%` (`742.5 ms` -> `449.6 ms`) |

## 3. Human SME vs. LLM-as-a-Judge Calibration

| Metric | Value |
| --- | ---: |
| Data Source | `reference_calibration_dataset` (24 pairs) |
| Cohen's Kappa (κ) | `0.8286` |
| % Agreement | `91.67%` |
| Spearman Rank Correlation (ρ) | `0.8428` |
| Mean Absolute Error (MAE) | `0.1625` |

## 4. Resource Footprint (`--lite` Profile) & Ingestion Throughput

| Metric | Value |
| --- | ---: |
| Measured `--lite` Total RAM | `1458.2 MiB` (`1.42 GiB`) |
| Standard Stack Baseline RAM | `8800.0 MiB` |
| Memory Footprint Reduction | `83.43%` |
| Batch Trace Ingestion Rate | `320.29 traces/sec` |

### Live Container Memory Breakdown

| Container | Memory (MiB) |
| --- | ---: |
| `stellar-stellar-backend-1` | `729.90 MiB` |
| `stellar-stellar-clickhouse-1` | `514.60 MiB` |
| `stellar-stellar-frontend-1` | `29.69 MiB` |
| `stellar-stellar-minio-1` | `61.05 MiB` |
| `stellar-stellar-mysql-1` | `47.26 MiB` |
| `stellar-stellar-python-backend-1` | `24.13 MiB` |
| `stellar-stellar-redis-1` | `5.32 MiB` |
| `stellar-stellar-zookeeper-1` | `46.26 MiB` |
