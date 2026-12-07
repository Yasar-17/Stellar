import unittest

from opik_guardrails import schemas
from opik_guardrails.services import validation_engine


class TestGuardrailValidators(unittest.TestCase):
    def test_secrets_validator_detects_and_redacts_keys(self) -> None:
        text = "My AWS key is AKIAIOSFODNN7EXAMPLE and OpenAI sk-proj-abcdefghijklmnop123456."
        config = validation_engine.build_validation_config_from_raw_dict(
            schemas.ValidationType.SECRETS,
            {"threshold": 0.5},
        )
        result = validation_engine.run_validator(
            schemas.ValidationType.SECRETS, text, config
        )
        self.assertFalse(result.validation_passed)
        details = result.validation_details.model_dump()
        self.assertIn("AWS_ACCESS_KEY", details["detected_secrets"])
        self.assertIn("OPENAI_API_KEY", details["detected_secrets"])
        self.assertIn("[REDACTED_AWS_ACCESS_KEY]", details["redacted_text"])
        self.assertIn("[REDACTED_OPENAI_API_KEY]", details["redacted_text"])
        self.assertNotIn("AKIAIOSFODNN7EXAMPLE", details["redacted_text"])

    def test_secrets_validator_passes_clean_text(self) -> None:
        config = validation_engine.build_validation_config_from_raw_dict(
            schemas.ValidationType.SECRETS,
            {},
        )
        result = validation_engine.run_validator(
            schemas.ValidationType.SECRETS,
            "This response summarizes the RAG latency benchmarks cleanly.",
            config,
        )
        self.assertTrue(result.validation_passed)

    def test_json_schema_validator_passes_fenced_json_with_required_keys(self) -> None:
        payload = 'Here is the structured verdict:\n```json\n{"status": "ok", "score": 0.92}\n```'
        config = validation_engine.build_validation_config_from_raw_dict(
            schemas.ValidationType.JSON_SCHEMA,
            {
                "required_keys": ["status", "score"],
                "property_types": {"status": "string", "score": "number"},
                "allow_markdown_fence": True,
            },
        )
        result = validation_engine.run_validator(
            schemas.ValidationType.JSON_SCHEMA, payload, config
        )
        self.assertTrue(result.validation_passed)

    def test_json_schema_validator_flags_missing_keys_and_wrong_types(self) -> None:
        payload = '{"status": 123}'
        config = validation_engine.build_validation_config_from_raw_dict(
            schemas.ValidationType.JSON_SCHEMA,
            {
                "required_keys": ["status", "score"],
                "property_types": {"status": "string", "score": "number"},
            },
        )
        result = validation_engine.run_validator(
            schemas.ValidationType.JSON_SCHEMA, payload, config
        )
        self.assertFalse(result.validation_passed)
        details = result.validation_details.model_dump()
        self.assertIn("score", details["missing_keys"])
        self.assertIn("status", details["type_mismatches"])


if __name__ == "__main__":
    unittest.main()

