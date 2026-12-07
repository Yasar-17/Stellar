import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from click.testing import CliRunner


def _load_gate_command():
    try:
        from opik.cli.gate import gate
        return gate
    except ImportError:
        gate_path = Path(__file__).resolve().parents[3] / "src" / "opik" / "cli" / "gate.py"
        spec = importlib.util.spec_from_file_location("stellar_gate_standalone", gate_path)
        assert spec and spec.loader
        mod = importlib.util.module_from_spec(spec)
        sys.modules["stellar_gate_standalone"] = mod
        spec.loader.exec_module(mod)
        return mod.gate


gate = _load_gate_command()


class TestStellarGateCli(unittest.TestCase):
    def test_stellar_gate_dry_run_passes(self) -> None:
        runner = CliRunner()
        result = runner.invoke(
            gate,
            [
                "--dry-run",
                "--min-score",
                "0.85",
                "--max-p95-latency-ms",
                "1000",
                "--max-cost-delta-pct",
                "15",
            ],
        )
        self.assertEqual(result.exit_code, 0)
        self.assertIn("Stellar Eval Quality Gate — ✅ PASSED", result.output)

    def test_stellar_gate_fails_on_score_regression(self) -> None:
        report = {
            "name": "pr-regression",
            "experiment_id": "exp-1",
            "dataset_id": "ds-1",
            "items": [
                {
                    "duration": 2500.0,
                    "total_estimated_cost": 0.05,
                    "feedback_scores": [{"name": "faithfulness", "value": 0.62}],
                }
            ],
            "baseline_items": [
                {
                    "duration": 500.0,
                    "total_estimated_cost": 0.01,
                    "feedback_scores": [{"name": "faithfulness", "value": 0.92}],
                }
            ],
        }
        with tempfile.TemporaryDirectory() as tmpdir:
            report_file = Path(tmpdir) / "report.json"
            report_file.write_text(json.dumps(report), encoding="utf-8")

            runner = CliRunner()
            result = runner.invoke(
                gate,
                [
                    "--input-json",
                    str(report_file),
                    "--min-score",
                    "0.85",
                    "--max-p95-latency-ms",
                    "2000",
                    "--max-cost-delta-pct",
                    "15",
                ],
            )
            self.assertEqual(result.exit_code, 1)
            self.assertIn("❌ FAILED", result.output)
            self.assertIn("Regression Failures", result.output)


if __name__ == "__main__":
    unittest.main()
