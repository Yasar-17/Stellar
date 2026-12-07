from .validator import JsonSchemaValidator


def construct_json_schema_validator() -> JsonSchemaValidator:
    return JsonSchemaValidator()

