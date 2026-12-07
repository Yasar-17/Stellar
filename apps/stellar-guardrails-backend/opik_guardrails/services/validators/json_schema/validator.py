import json
import re
from typing import Any, Dict, List, Optional

import pydantic

from opik_guardrails import schemas
from .. import base_validator

_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)\s*```", re.IGNORECASE)

_TYPE_MAP = {
    "string": str,
    "number": (int, float),
    "boolean": bool,
    "array": list,
    "object": dict,
}


class JsonSchemaValidationDetails(pydantic.BaseModel):
    valid_json: bool
    missing_keys: List[str]
    type_mismatches: Dict[str, str]
    error: Optional[str] = None


class JsonSchemaValidator(base_validator.BaseValidator):
    def validate(
        self,
        text: str,
        config: schemas.JsonSchemaValidationConfig,
    ) -> schemas.ValidationResult:
        candidate = text.strip()
        if config.allow_markdown_fence:
            match = _FENCE_RE.search(candidate)
            if match:
                candidate = match.group(1).strip()

        parsed: Any = None
        parse_error: Optional[str] = None
        try:
            parsed = json.loads(candidate)
        except json.JSONDecodeError as exc:
            parse_error = f"Invalid JSON: {exc.msg}"

        missing_keys: List[str] = []
        type_mismatches: Dict[str, str] = {}

        if parse_error is None:
            if config.required_keys or config.property_types:
                if not isinstance(parsed, dict):
                    parse_error = "Expected top-level JSON object"
                else:
                    for key in config.required_keys:
                        if key not in parsed:
                            missing_keys.append(key)
                    for key, expected_type in config.property_types.items():
                        if key in parsed:
                            py_type = _TYPE_MAP.get(expected_type.lower())
                            val = parsed[key]
                            is_bool_num_conflict = (
                                expected_type.lower() == "number" and isinstance(val, bool)
                            )
                            if py_type and (not isinstance(val, py_type) or is_bool_num_conflict):
                                type_mismatches[key] = (
                                    f"expected {expected_type}, got {type(val).__name__}"
                                )

        passed = parse_error is None and len(missing_keys) == 0 and len(type_mismatches) == 0

        return schemas.ValidationResult(
            validation_passed=passed,
            validation_details=JsonSchemaValidationDetails(
                valid_json=parse_error is None,
                missing_keys=missing_keys,
                type_mismatches=type_mismatches,
                error=parse_error,
            ),
            type=schemas.ValidationType.JSON_SCHEMA,
            validation_config=config,
        )

