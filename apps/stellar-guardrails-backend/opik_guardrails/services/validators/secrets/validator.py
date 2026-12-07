import math
import re
from typing import Dict, List, Tuple

import pydantic

from opik_guardrails import schemas
from .. import base_validator


class SecretFinding(pydantic.BaseModel):
    secret_type: str
    start: int
    end: int
    score: float
    preview: str


class SecretsValidationDetails(pydantic.BaseModel):
    detected_secrets: Dict[str, List[SecretFinding]]
    redacted_text: str


_SECRET_PATTERNS: List[Tuple[str, re.Pattern[str], float]] = [
    ("AWS_ACCESS_KEY", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"), 0.99),
    (
        "OPENAI_API_KEY",
        re.compile(r"\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b"),
        0.98,
    ),
    (
        "GITHUB_TOKEN",
        re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}\b"),
        0.99,
    ),
    ("STRIPE_LIVE_KEY", re.compile(r"\bsk_live_[A-Za-z0-9]{16,}\b"), 0.99),
    ("SLACK_TOKEN", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"), 0.97),
    (
        "PRIVATE_KEY_BLOCK",
        re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----"),
        1.0,
    ),
    (
        "JWT_TOKEN",
        re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b"),
        0.92,
    ),
]

_ASSIGNMENT_PATTERN = re.compile(
    r"""(?i)\b(?:api_key|secret_key|access_token|auth_token|password|passwd|bearer)\s*[:=]\s*["']?([A-Za-z0-9_/+=-]{16,})["']?"""
)


def shannon_entropy(value: str) -> float:
    if not value:
        return 0.0
    counts: Dict[str, int] = {}
    for ch in value:
        counts[ch] = counts.get(ch, 0) + 1
    length = len(value)
    return -sum((c / length) * math.log2(c / length) for c in counts.values())


def _mask_preview(raw: str) -> str:
    if len(raw) <= 8:
        return "***"
    return f"{raw[:4]}...{raw[-3:]}"


class SecretsValidator(base_validator.BaseValidator):
    def validate(
        self,
        text: str,
        config: schemas.SecretsValidationConfig,
    ) -> schemas.ValidationResult:
        findings: Dict[str, List[SecretFinding]] = {}
        spans: List[Tuple[int, int, str]] = []

        for secret_type, pattern, score in _SECRET_PATTERNS:
            if secret_type == "JWT_TOKEN" and not config.detect_jwt:
                continue
            if score < config.threshold:
                continue
            for match in pattern.finditer(text):
                finding = SecretFinding(
                    secret_type=secret_type,
                    start=match.start(),
                    end=match.end(),
                    score=score,
                    preview=_mask_preview(match.group(0)),
                )
                findings.setdefault(secret_type, []).append(finding)
                spans.append((match.start(), match.end(), f"[REDACTED_{secret_type}]"))

        for match in _ASSIGNMENT_PATTERN.finditer(text):
            secret_val = match.group(1)
            entropy = shannon_entropy(secret_val)
            if entropy >= config.min_entropy and 0.85 >= config.threshold:
                start, end = match.start(1), match.end(1)
                if not any(s <= start and end <= e for s, e, _ in spans):
                    findings.setdefault("HIGH_ENTROPY_SECRET", []).append(
                        SecretFinding(
                            secret_type="HIGH_ENTROPY_SECRET",
                            start=start,
                            end=end,
                            score=min(0.99, round(entropy / 5.0, 2)),
                            preview=_mask_preview(secret_val),
                        )
                    )
                    spans.append((start, end, "[REDACTED_SECRET]"))

        redacted = text
        for start, end, replacement in sorted(spans, key=lambda x: x[0], reverse=True):
            redacted = redacted[:start] + replacement + redacted[end:]

        return schemas.ValidationResult(
            validation_passed=len(findings) == 0,
            validation_details=SecretsValidationDetails(
                detected_secrets=findings,
                redacted_text=redacted,
            ),
            type=schemas.ValidationType.SECRETS,
            validation_config=config,
        )

