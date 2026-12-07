from typing import Any, Callable, Dict, Type

from opik_guardrails import schemas

from .validators import base_validator
from .validators import json_schema
from .validators import secrets

_VALIDATION_CONFIG_TYPES_MAPPING: Dict[
    schemas.ValidationType, Type[schemas.ValidationConfig]
] = {
    schemas.ValidationType.PII: schemas.PIIValidationConfig,
    schemas.ValidationType.TOPIC: schemas.TopicValidationConfig,
    schemas.ValidationType.PROMPT_INJECTION: schemas.PromptInjectionValidationConfig,
    schemas.ValidationType.CUSTOM_CLASSIFIER: schemas.CustomClassifierValidationConfig,
    schemas.ValidationType.SECRETS: schemas.SecretsValidationConfig,
    schemas.ValidationType.JSON_SCHEMA: schemas.JsonSchemaValidationConfig,
}


def _load_pii() -> base_validator.BaseValidator:
    from .validators import pii

    return pii.construct_pii_validator()


def _load_topic() -> base_validator.BaseValidator:
    from .validators import topic

    return topic.construct_topic_validator()


def _load_prompt_injection() -> base_validator.BaseValidator:
    from .validators import prompt_injection

    return prompt_injection.construct_prompt_injection_validator()


def _load_custom_classifier() -> base_validator.BaseValidator:
    from .validators import custom_classifier

    return custom_classifier.construct_custom_classifier_validator()


_VALIDATOR_BUILDERS: Dict[
    schemas.ValidationType, Callable[[], base_validator.BaseValidator]
] = {
    schemas.ValidationType.PII: _load_pii,
    schemas.ValidationType.TOPIC: _load_topic,
    schemas.ValidationType.PROMPT_INJECTION: _load_prompt_injection,
    schemas.ValidationType.CUSTOM_CLASSIFIER: _load_custom_classifier,
    schemas.ValidationType.SECRETS: secrets.construct_secrets_validator,
    schemas.ValidationType.JSON_SCHEMA: json_schema.construct_json_schema_validator,
}

_VALIDATORS_CACHE: Dict[schemas.ValidationType, base_validator.BaseValidator] = {}


def get_validator(
    validation_type: schemas.ValidationType,
) -> base_validator.BaseValidator:
    validator = _VALIDATORS_CACHE.get(validation_type)
    if validator is None:
        validator = _VALIDATOR_BUILDERS[validation_type]()
        _VALIDATORS_CACHE[validation_type] = validator
    return validator


def run_validator(
    validation_type: schemas.ValidationType,
    text: str,
    config: schemas.ValidationConfig,
) -> schemas.ValidationResult:
    return get_validator(validation_type).validate(text, config)


def build_validation_config_from_raw_dict(
    validation_type: schemas.ValidationType,
    config_dict: Dict[str, Any],
) -> schemas.ValidationConfig:
    return _VALIDATION_CONFIG_TYPES_MAPPING[validation_type](**config_dict)
