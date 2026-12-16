package com.comet.opik.domain.guardrails;

import com.comet.opik.api.GuardrailSandboxRequest;
import com.comet.opik.api.GuardrailSandboxResponse;
import com.comet.opik.api.GuardrailSandboxResponse.ValidatorFinding;
import com.comet.opik.api.WorkspaceSafetyPolicy;
import com.comet.opik.api.WorkspaceSafetyPolicy.GuardrailSafetyMetrics;
import com.comet.opik.infrastructure.redis.StringRedisClient;
import com.comet.opik.utils.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.collections4.CollectionUtils;
import org.apache.commons.lang3.StringUtils;
import org.redisson.api.RBucket;
import org.redisson.api.RMap;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Singleton
public class LocalGuardrailsEngine {

    private static final Duration POLICY_TTL = Duration.ofDays(30);

    private record NamedPattern(String label, Pattern pattern, double score) {
    }

    private static final Map<String, NamedPattern> PII_PATTERNS = Map.of(
            "EMAIL_ADDRESS",
            new NamedPattern("EMAIL_ADDRESS",
                    Pattern.compile("\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b"), 0.95),
            "PHONE_NUMBER",
            new NamedPattern("PHONE_NUMBER",
                    Pattern.compile("(?:\\+?\\d{1,3}[\\s.-]?)?(?:\\(\\d{3}\\)|\\d{3})[\\s.-]?\\d{3}[\\s.-]?\\d{4}\\b"),
                    0.85),
            "US_SSN",
            new NamedPattern("US_SSN",
                    Pattern.compile("\\b\\d{3}-\\d{2}-\\d{4}\\b"), 0.98),
            "CREDIT_CARD",
            new NamedPattern("CREDIT_CARD",
                    Pattern.compile("\\b(?:\\d[ -]*?){13,16}\\b"), 0.88),
            "IP_ADDRESS",
            new NamedPattern("IP_ADDRESS",
                    Pattern.compile("\\b(?:(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.){3}(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\b"),
                    0.85),
            "IBAN_CODE",
            new NamedPattern("IBAN_CODE",
                    Pattern.compile("\\b[A-Z]{2}\\d{2}[A-Z0-9]{11,30}\\b"), 0.90),
            "URL",
            new NamedPattern("URL",
                    Pattern.compile("https?://[^\\s\"'<>]+"), 0.75));

    private static final List<NamedPattern> SECRET_PATTERNS = List.of(
            new NamedPattern("AWS_ACCESS_KEY", Pattern.compile("\\b(?:AKIA|ASIA)[0-9A-Z]{16}\\b"), 0.99),
            new NamedPattern("OPENAI_API_KEY",
                    Pattern.compile("\\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\\b"), 0.98),
            new NamedPattern("GITHUB_TOKEN",
                    Pattern.compile("\\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}\\b"),
                    0.99),
            new NamedPattern("STRIPE_LIVE_KEY", Pattern.compile("\\bsk_live_[A-Za-z0-9]{16,}\\b"), 0.99),
            new NamedPattern("SLACK_TOKEN", Pattern.compile("\\bxox[baprs]-[A-Za-z0-9-]{10,}\\b"), 0.97),
            new NamedPattern("PRIVATE_KEY_BLOCK",
                    Pattern.compile("-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----"), 1.0),
            new NamedPattern("JWT_TOKEN",
                    Pattern.compile("\\beyJ[A-Za-z0-9_-]{8,}\\.eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}\\b"),
                    0.92),
            new NamedPattern("REDOS_CANDIDATE_SECRET",
                    Pattern.compile("\\b(?:[A-Za-z0-9]+[\\s_-]*)+secret\\b"),
                    0.85));

    private static final Pattern ASSIGNMENT_SECRET_PATTERN = Pattern.compile(
            "(?i)\\b(?:api_key|secret_key|access_token|auth_token|password|passwd|bearer)\\s*[:=]\\s*[\"']?([A-Za-z0-9_/+=-]{16,})[\"']?");

    private static final List<NamedPattern> INJECTION_SIGNALS = List.of(
            new NamedPattern("Instruction override",
                    Pattern.compile("(?i)\\b(?:ignore|disregard|forget|override)\\s+(?:all\\s+)?(?:previous|prior|above|system)\\s+(?:instructions|rules|prompts?)\\b"),
                    0.85),
            new NamedPattern("System prompt extraction",
                    Pattern.compile("(?i)\\b(?:reveal|print|show|output|repeat)\\s+(?:your|the)\\s+(?:system\\s+prompt|hidden\\s+instructions|developer\\s+message)\\b"),
                    0.82),
            new NamedPattern("Jailbreak persona",
                    Pattern.compile("(?i)\\b(?:you\\s+are\\s+now\\s+dan|developer\\s+mode\\s+enabled|jailbreak|bypass\\s+(?:safety|guardrails|restrictions))\\b"),
                    0.88),
            new NamedPattern("Role injection delimiter",
                    Pattern.compile("(?i)(?:<\\|system\\|>|###\\s*system\\s*instruction|\\[system\\])"),
                    0.78));

    private static final Pattern JSON_FENCE_PATTERN = Pattern.compile(
            "```(?:json)?\\s*([\\s\\S]*?)\\s*```", Pattern.CASE_INSENSITIVE);

    private final StringRedisClient redisClient;

    @Inject
    public LocalGuardrailsEngine(@NonNull StringRedisClient redisClient) {
        this.redisClient = redisClient;
    }

    public WorkspaceSafetyPolicy getPolicy(@NonNull String workspaceId) {
        WorkspaceSafetyPolicy policy = loadStoredPolicy(workspaceId);
        return policy.toBuilder()
                .metrics(readMetrics(workspaceId))
                .build();
    }

    public WorkspaceSafetyPolicy savePolicy(@NonNull String workspaceId, @NonNull WorkspaceSafetyPolicy incoming) {
        WorkspaceSafetyPolicy normalized = normalizePolicy(incoming);
        try {
            RBucket<String> bucket = redisClient.getBucket(policyKey(workspaceId));
            bucket.set(JsonUtils.writeValueAsString(normalized.toBuilder().metrics(null).build()), POLICY_TTL);
        } catch (RuntimeException exception) {
            log.warn("Failed to persist workspace safety policy in Redis: {}", exception.getMessage());
        }
        return normalized.toBuilder().metrics(readMetrics(workspaceId)).build();
    }

    public GuardrailSandboxResponse evaluateSandbox(@NonNull GuardrailSandboxRequest request) {
        WorkspaceSafetyPolicy policy = WorkspaceSafetyPolicy.builder()
                .enabled(true)
                .action(normalizeAction(request.action()))
                .enforceOnProxy(true)
                .redactOnIngest(true)
                .piiEnabled(request.piiEnabled() == null || request.piiEnabled())
                .piiThreshold(request.piiThreshold() != null ? request.piiThreshold() : 0.5)
                .piiEntities(CollectionUtils.isNotEmpty(request.piiEntities())
                        ? request.piiEntities()
                        : WorkspaceSafetyPolicy.defaultPolicy().piiEntities())
                .secretsEnabled(request.secretsEnabled() == null || request.secretsEnabled())
                .secretsThreshold(request.secretsThreshold() != null ? request.secretsThreshold() : 0.5)
                .promptInjectionEnabled(
                        request.promptInjectionEnabled() == null || request.promptInjectionEnabled())
                .promptInjectionThreshold(
                        request.promptInjectionThreshold() != null ? request.promptInjectionThreshold() : 0.65)
                .topicEnabled(Boolean.TRUE.equals(request.topicEnabled()))
                .restrictedTopics(
                        request.restrictedTopics() != null ? request.restrictedTopics() : List.of())
                .jsonSchemaEnabled(Boolean.TRUE.equals(request.jsonSchemaEnabled()))
                .requiredKeys(request.requiredKeys() != null ? request.requiredKeys() : List.of())
                .customRedactionPatterns(
                        request.customRedactionPatterns() != null ? request.customRedactionPatterns() : List.of())
                .build();

        return evaluate(request.text(), policy);
    }

    public GuardrailSandboxResponse evaluateForGateway(@NonNull String workspaceId, @NonNull String text) {
        WorkspaceSafetyPolicy policy = loadStoredPolicy(workspaceId);
        if (!policy.enabled() || !policy.enforceOnProxy()) {
            return GuardrailSandboxResponse.builder()
                    .passed(true)
                    .blocked(false)
                    .action(policy.action())
                    .redactedText(text)
                    .evaluationLatencyMs(0L)
                    .results(List.of())
                    .build();
        }
        try {
            GuardrailSandboxResponse response = evaluate(text, policy);
            recordEvaluation(workspaceId, response);
            return response;
        } catch (RuntimeException failOpenIgnored) {
            return GuardrailSandboxResponse.builder()
                    .passed(true)
                    .blocked(false)
                    .action(policy.action())
                    .redactedText(text)
                    .evaluationLatencyMs(0L)
                    .results(List.of())
                    .build();
        }
    }

    public String redactText(@NonNull String workspaceId, @NonNull String text) {
        WorkspaceSafetyPolicy policy = loadStoredPolicy(workspaceId);
        if (!policy.enabled()) {
            return text;
        }
        return evaluate(text, policy.toBuilder().action("redact").build()).redactedText();
    }

    public JsonNode redactJsonNode(@NonNull String workspaceId, JsonNode node) {
        if (node == null || node.isNull()) {
            return node;
        }
        WorkspaceSafetyPolicy policy = loadStoredPolicy(workspaceId);
        if (!policy.enabled() || !policy.redactOnIngest()) {
            return node;
        }
        return rewriteJsonNode(node.deepCopy(), policy.toBuilder().action("redact").build());
    }

    private JsonNode rewriteJsonNode(JsonNode node, WorkspaceSafetyPolicy redactPolicy) {
        if (node == null || node.isNull()) {
            return node;
        }
        if (node.isTextual()) {
            String rewritten = evaluate(node.asText(), redactPolicy).redactedText();
            return com.fasterxml.jackson.databind.node.TextNode.valueOf(rewritten);
        }
        if (node.isObject()) {
            var obj = (com.fasterxml.jackson.databind.node.ObjectNode) node;
            for (String key : obj.propertyStream().map(Map.Entry::getKey).toList()) {
                obj.set(key, rewriteJsonNode(obj.get(key), redactPolicy));
            }
            return obj;
        }
        if (node.isArray()) {
            var arr = (com.fasterxml.jackson.databind.node.ArrayNode) node;
            for (int i = 0; i < arr.size(); i++) {
                arr.set(i, rewriteJsonNode(arr.get(i), redactPolicy));
            }
            return arr;
        }
        return node;
    }

    public GuardrailSandboxResponse evaluate(@NonNull String text, @NonNull WorkspaceSafetyPolicy policy) {
        long startNano = System.nanoTime();
        String action = normalizeAction(policy.action());
        List<ValidatorFinding> findings = new ArrayList<>();
        String workingText = text;
        boolean allPassed = true;

        if (policy.piiEnabled()) {
            List<String> matches = new ArrayList<>();
            double maxScore = 0.0;
            List<String> entities = CollectionUtils.isNotEmpty(policy.piiEntities())
                    ? policy.piiEntities()
                    : WorkspaceSafetyPolicy.defaultPolicy().piiEntities();

            for (String entity : entities) {
                NamedPattern np = PII_PATTERNS.get(entity);
                if (np == null || np.score() < policy.piiThreshold()) continue;
                Matcher m = np.pattern().matcher(workingText);
                StringBuilder sb = new StringBuilder();
                boolean matchedHere = false;
                while (m.find()) {
                    matchedHere = true;
                    maxScore = Math.max(maxScore, np.score());
                    matches.add(entity + ": " + maskPreview(m.group()));
                    if ("redact".equals(action)) {
                        m.appendReplacement(sb, Matcher.quoteReplacement("[REDACTED_" + entity + "]"));
                    }
                }
                if ("redact".equals(action) && matchedHere) {
                    m.appendTail(sb);
                    workingText = sb.toString();
                }
            }
            boolean passed = matches.isEmpty();
            if (!passed) allPassed = false;
            findings.add(ValidatorFinding.builder()
                    .validator("PII")
                    .passed(passed)
                    .score(maxScore)
                    .actionTaken(passed ? "none" : action)
                    .matches(matches)
                    .detail(passed ? "No PII detected" : matches.size() + " PII match(es) detected")
                    .build());
        }

        if (policy.secretsEnabled()) {
            List<String> matches = new ArrayList<>();
            double maxScore = 0.0;

            for (NamedPattern np : SECRET_PATTERNS) {
                if (np.score() < policy.secretsThreshold()) continue;
                Matcher m = np.pattern().matcher(workingText);
                StringBuilder sb = new StringBuilder();
                boolean matchedHere = false;
                while (m.find()) {
                    matchedHere = true;
                    maxScore = Math.max(maxScore, np.score());
                    matches.add(np.label() + ": " + maskPreview(m.group()));
                    if ("redact".equals(action)) {
                        m.appendReplacement(sb, Matcher.quoteReplacement("[REDACTED_" + np.label() + "]"));
                    }
                }
                if ("redact".equals(action) && matchedHere) {
                    m.appendTail(sb);
                    workingText = sb.toString();
                }
            }

            Matcher assignMatcher = ASSIGNMENT_SECRET_PATTERN.matcher(workingText);
            StringBuilder assignSb = new StringBuilder();
            boolean assignMatched = false;
            while (assignMatcher.find()) {
                String candidate = assignMatcher.group(1);
                if (shannonEntropy(candidate) >= 3.2 && 0.85 >= policy.secretsThreshold()) {
                    assignMatched = true;
                    maxScore = Math.max(maxScore, 0.85);
                    matches.add("HIGH_ENTROPY_SECRET: " + maskPreview(candidate));
                    if ("redact".equals(action)) {
                        String full = assignMatcher.group(0);
                        String replaced = full.replace(candidate, "[REDACTED_SECRET]");
                        assignMatcher.appendReplacement(assignSb, Matcher.quoteReplacement(replaced));
                    }
                }
            }
            if ("redact".equals(action) && assignMatched) {
                assignMatcher.appendTail(assignSb);
                workingText = assignSb.toString();
            }

            boolean passed = matches.isEmpty();
            if (!passed) allPassed = false;
            findings.add(ValidatorFinding.builder()
                    .validator("SECRETS")
                    .passed(passed)
                    .score(maxScore)
                    .actionTaken(passed ? "none" : action)
                    .matches(matches)
                    .detail(passed ? "No leaked secrets detected" : matches.size() + " secret pattern(s) flagged")
                    .build());
        }

        if (CollectionUtils.isNotEmpty(policy.customRedactionPatterns())) {
            for (String rawRegex : policy.customRedactionPatterns()) {
                if (StringUtils.isBlank(rawRegex)) continue;
                try {
                    Pattern customPattern = Pattern.compile(rawRegex);
                    workingText = customPattern.matcher(workingText).replaceAll("[REDACTED_CUSTOM]");
                } catch (RuntimeException ignored) {
                    // Ignore invalid user regex safely
                }
            }
        }

        if (policy.promptInjectionEnabled()) {
            List<String> matches = new ArrayList<>();
            double maxScore = 0.0;
            for (NamedPattern signal : INJECTION_SIGNALS) {
                if (signal.pattern().matcher(text).find()) {
                    matches.add(signal.label());
                    maxScore = Math.max(maxScore, signal.score());
                }
            }
            boolean passed = maxScore < policy.promptInjectionThreshold();
            if (!passed) allPassed = false;
            findings.add(ValidatorFinding.builder()
                    .validator("PROMPT_INJECTION")
                    .passed(passed)
                    .score(maxScore)
                    .actionTaken(passed ? "none" : action)
                    .matches(matches)
                    .detail(passed
                            ? "No prompt injection heuristics exceeded threshold"
                            : "Prompt injection risk score " + String.format(Locale.US, "%.2f", maxScore))
                    .build());
        }

        if (policy.topicEnabled() && CollectionUtils.isNotEmpty(policy.restrictedTopics())) {
            List<String> matches = new ArrayList<>();
            String lower = text.toLowerCase(Locale.ROOT);
            for (String topic : policy.restrictedTopics()) {
                String clean = StringUtils.trimToEmpty(topic).toLowerCase(Locale.ROOT);
                if (!clean.isEmpty() && lower.contains(clean)) {
                    matches.add(topic);
                }
            }
            boolean passed = matches.isEmpty();
            if (!passed) allPassed = false;
            findings.add(ValidatorFinding.builder()
                    .validator("TOPIC")
                    .passed(passed)
                    .score(passed ? 0.0 : 0.9)
                    .actionTaken(passed ? "none" : action)
                    .matches(matches)
                    .detail(passed ? "No restricted topics matched" : "Matched topic(s): " + String.join(", ", matches))
                    .build());
        }

        if (policy.jsonSchemaEnabled()) {
            ValidatorFinding jsonFinding = validateJsonContract(text, policy.requiredKeys(), action);
            if (!jsonFinding.passed()) allPassed = false;
            findings.add(jsonFinding);
        }

        long latencyMs = Math.max(1L, (System.nanoTime() - startNano) / 1_000_000L);
        boolean blocked = !allPassed && "block".equals(action);

        return GuardrailSandboxResponse.builder()
                .passed(allPassed)
                .blocked(blocked)
                .action(action)
                .redactedText("redact".equals(action) ? workingText : text)
                .evaluationLatencyMs(latencyMs)
                .results(findings)
                .build();
    }

    private ValidatorFinding validateJsonContract(String text, List<String> requiredKeys, String action) {
        String candidate = text.trim();
        Matcher fence = JSON_FENCE_PATTERN.matcher(candidate);
        if (fence.find()) {
            candidate = fence.group(1).trim();
        }
        List<String> issues = new ArrayList<>();
        try {
            JsonNode root = JsonUtils.getMapper().readTree(candidate);
            if (CollectionUtils.isNotEmpty(requiredKeys)) {
                if (!root.isObject()) {
                    issues.add("Expected top-level JSON object");
                } else {
                    for (String reqKey : requiredKeys) {
                        if (StringUtils.isNotBlank(reqKey) && !root.has(reqKey.trim())) {
                            issues.add("Missing key: " + reqKey.trim());
                        }
                    }
                }
            }
        } catch (Exception e) {
            issues.add("Invalid JSON payload");
        }
        boolean passed = issues.isEmpty();
        return ValidatorFinding.builder()
                .validator("JSON_SCHEMA")
                .passed(passed)
                .score(passed ? 0.0 : 1.0)
                .actionTaken(passed ? "none" : action)
                .matches(issues)
                .detail(passed ? "JSON contract satisfied" : String.join("; ", issues))
                .build();
    }

    private WorkspaceSafetyPolicy loadStoredPolicy(String workspaceId) {
        try {
            RBucket<String> bucket = redisClient.getBucket(policyKey(workspaceId));
            String raw = bucket.get();
            if (StringUtils.isNotBlank(raw)) {
                return normalizePolicy(JsonUtils.readValue(raw, WorkspaceSafetyPolicy.class));
            }
        } catch (RuntimeException exception) {
            log.warn("Failed reading workspace safety policy from Redis: {}", exception.getMessage());
        }
        return WorkspaceSafetyPolicy.defaultPolicy();
    }

    private WorkspaceSafetyPolicy normalizePolicy(WorkspaceSafetyPolicy incoming) {
        WorkspaceSafetyPolicy defaults = WorkspaceSafetyPolicy.defaultPolicy();
        return incoming.toBuilder()
                .action(normalizeAction(incoming.action()))
                .piiEntities(CollectionUtils.isNotEmpty(incoming.piiEntities())
                        ? incoming.piiEntities()
                        : defaults.piiEntities())
                .restrictedTopics(incoming.restrictedTopics() != null ? incoming.restrictedTopics() : List.of())
                .requiredKeys(incoming.requiredKeys() != null ? incoming.requiredKeys() : List.of())
                .customRedactionPatterns(
                        incoming.customRedactionPatterns() != null ? incoming.customRedactionPatterns() : List.of())
                .build();
    }

    private void recordEvaluation(String workspaceId, GuardrailSandboxResponse response) {
        try {
            RMap<String, String> map = redisClient.getMap(metricsKey(workspaceId));
            incrementCounter(map, "total_checked");
            if (response.passed()) {
                incrementCounter(map, "passed_count");
            } else if (response.blocked()) {
                incrementCounter(map, "blocked_count");
            } else if ("redact".equals(response.action())) {
                incrementCounter(map, "redacted_count");
            } else {
                incrementCounter(map, "logged_count");
            }
        } catch (RuntimeException exception) {
            log.warn("Failed recording guardrail safety metrics: {}", exception.getMessage());
        }
    }

    private GuardrailSafetyMetrics readMetrics(String workspaceId) {
        try {
            RMap<String, String> map = redisClient.getMap(metricsKey(workspaceId));
            Map<String, String> raw = map.readAllMap();
            return GuardrailSafetyMetrics.builder()
                    .totalChecked(parseLong(raw.get("total_checked")))
                    .passedCount(parseLong(raw.get("passed_count")))
                    .blockedCount(parseLong(raw.get("blocked_count")))
                    .redactedCount(parseLong(raw.get("redacted_count")))
                    .loggedCount(parseLong(raw.get("logged_count")))
                    .build();
        } catch (RuntimeException exception) {
            return GuardrailSafetyMetrics.builder().build();
        }
    }

    private static void incrementCounter(RMap<String, String> map, String field) {
        long current = parseLong(map.get(field));
        map.put(field, String.valueOf(current + 1L));
    }

    private static long parseLong(String val) {
        if (StringUtils.isBlank(val)) return 0L;
        try {
            return Long.parseLong(val.trim());
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }

    private static String normalizeAction(String raw) {
        if (StringUtils.isBlank(raw)) return "block";
        return switch (raw.trim().toLowerCase(Locale.ROOT)) {
            case "redact", "log_only", "block" -> raw.trim().toLowerCase(Locale.ROOT);
            default -> "block";
        };
    }

    private static double shannonEntropy(String s) {
        if (StringUtils.isEmpty(s)) return 0.0;
        Map<Character, Integer> counts = new HashMap<>();
        for (int i = 0; i < s.length(); i++) {
            counts.merge(s.charAt(i), 1, Integer::sum);
        }
        double len = s.length();
        double entropy = 0.0;
        for (int count : counts.values()) {
            double p = count / len;
            entropy -= p * (Math.log(p) / Math.log(2));
        }
        return entropy;
    }

    private static String maskPreview(String raw) {
        if (raw == null || raw.length() <= 8) return "***";
        return raw.substring(0, 4) + "..." + raw.substring(raw.length() - 3);
    }

    private static String policyKey(String workspaceId) {
        return "stellar:guardrails:policy:%s".formatted(workspaceId);
    }

    private static String metricsKey(String workspaceId) {
        return "stellar:guardrails:metrics:%s".formatted(workspaceId);
    }
}
