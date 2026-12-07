from .validator import SecretsValidator


def construct_secrets_validator() -> SecretsValidator:
    return SecretsValidator()

