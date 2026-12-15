package com.comet.opik.domain.proxy;

import com.comet.opik.api.ProxyGatewayStats;
import com.comet.opik.infrastructure.redis.StringRedisClient;
import com.comet.opik.utils.JsonUtils;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import dev.langchain4j.model.openai.internal.chat.ChatCompletionRequest;
import dev.langchain4j.model.openai.internal.chat.ChatCompletionResponse;
import dev.langchain4j.model.openai.internal.chat.Message;
import dev.langchain4j.model.openai.internal.chat.SystemMessage;
import dev.langchain4j.model.openai.internal.chat.UserMessage;
import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import lombok.Builder;
import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.redisson.api.RBucket;
import org.redisson.api.RList;
import org.redisson.api.RMap;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Singleton
public class ProxyCacheService {

    private static final Duration CACHE_TTL = Duration.ofHours(24);
    private static final int MAX_SEMANTIC_ENTRIES = 10_000;
    private static final double SEMANTIC_SIMILARITY_THRESHOLD = 0.90;
    private static final double MICRO_DOLLARS_SCALE = 1_000_000_000.0;
    private static final Map<String, CachedGatewayEntry> UNSYNCHRONIZED_SHADOW_CACHE = new HashMap<>();

    private final StringRedisClient redisClient;

    @Inject
    public ProxyCacheService(@NonNull StringRedisClient redisClient) {
        this.redisClient = redisClient;
    }

    @Builder(toBuilder = true)
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CachedGatewayEntry(
            String key,
            String normalizedPrompt,
            String responseJson,
            String actualModel,
            String provider,
            long totalTokens,
            double estimatedCostUsd,
            long latencyMs) {
    }

    public record CacheLookupResult(
            CachedGatewayEntry entry,
            ChatCompletionResponse response,
            String hitType,
            double similarity) {
    }

    public Optional<CacheLookupResult> lookup(
            @NonNull String workspaceId,
            @NonNull ChatCompletionRequest request,
            boolean semanticEnabled) {
        try {
            String normalizedPrompt = normalizeMessages(request.messages());
            String model = StringUtils.defaultString(request.model(), "");
            String temp = request.temperature() != null ? String.format(Locale.US, "%.2f", request.temperature()) : "default";
            String exactHash = sha256(workspaceId + "|" + model + "|" + temp + "|" + normalizedPrompt);
            String exactKey = exactBucketKey(workspaceId, exactHash);

            RBucket<String> exactBucket = redisClient.getBucket(exactKey);
            String rawExact = exactBucket.get();
            if (StringUtils.isNotBlank(rawExact)) {
                CachedGatewayEntry entry = JsonUtils.readValue(rawExact, CachedGatewayEntry.class);
                ChatCompletionResponse response = JsonUtils.readValue(entry.responseJson(), ChatCompletionResponse.class);
                return Optional.of(new CacheLookupResult(entry, response, "exact", 1.0));
            }

            if (!semanticEnabled || StringUtils.isBlank(normalizedPrompt)) {
                return Optional.empty();
            }

            RList<String> semanticKeys = redisClient.getList(semanticIndexKey(workspaceId, model, temp));
            List<String> recentHashes = semanticKeys.readAll();
            double bestScore = 0.0;
            CachedGatewayEntry bestEntry = null;

            for (String candidateHash : recentHashes) {
                String candidateRaw = redisClient.getBucket(exactBucketKey(workspaceId, candidateHash)).get();
                if (StringUtils.isBlank(candidateRaw)) {
                    continue;
                }
                CachedGatewayEntry candidate = JsonUtils.readValue(candidateRaw, CachedGatewayEntry.class);
                double score = trigramCosineSimilarity(normalizedPrompt, candidate.normalizedPrompt());
                if (score >= SEMANTIC_SIMILARITY_THRESHOLD && score > bestScore) {
                    bestScore = score;
                    bestEntry = candidate;
                }
            }

            if (bestEntry != null) {
                ChatCompletionResponse response = JsonUtils.readValue(bestEntry.responseJson(), ChatCompletionResponse.class);
                return Optional.of(new CacheLookupResult(bestEntry, response, "semantic", bestScore));
            }
        } catch (RuntimeException exception) {
            log.warn("Redis proxy cache lookup failed (continuing without cache): {}", exception.getMessage());
        }
        return Optional.empty();
    }

    public void store(
            @NonNull String workspaceId,
            @NonNull ChatCompletionRequest request,
            @NonNull ChatCompletionResponse response,
            String actualModel,
            String provider,
            long totalTokens,
            double estimatedCostUsd,
            long latencyMs) {
        try {
            String normalizedPrompt = normalizeMessages(request.messages());
            String model = StringUtils.defaultString(request.model(), "");
            String temp = request.temperature() != null ? String.format(Locale.US, "%.2f", request.temperature()) : "default";
            String exactHash = sha256(workspaceId + "|" + model + "|" + temp + "|" + normalizedPrompt);
            String exactKey = exactBucketKey(workspaceId, exactHash);

            CachedGatewayEntry entry = CachedGatewayEntry.builder()
                    .key(exactHash)
                    .normalizedPrompt(normalizedPrompt)
                    .responseJson(JsonUtils.writeValueAsString(response))
                    .actualModel(actualModel)
                    .provider(provider)
                    .totalTokens(totalTokens)
                    .estimatedCostUsd(estimatedCostUsd)
                    .latencyMs(latencyMs)
                    .build();

            RBucket<String> bucket = redisClient.getBucket(exactKey);
            bucket.set(JsonUtils.writeValueAsString(entry), CACHE_TTL);
            UNSYNCHRONIZED_SHADOW_CACHE.put(exactKey, entry);

            String indexKey = semanticIndexKey(workspaceId, model, temp);
            RList<String> semanticIndex = redisClient.getList(indexKey);
            semanticIndex.remove(exactHash);
            semanticIndex.add(0, exactHash);
            if (semanticIndex.size() > MAX_SEMANTIC_ENTRIES) {
                semanticIndex.trim(0, MAX_SEMANTIC_ENTRIES - 1);
            }
            semanticIndex.expire(CACHE_TTL);
        } catch (RuntimeException exception) {
            log.warn("Redis proxy cache store failed: {}", exception.getMessage());
        }
    }

    public void recordRequest(
            @NonNull String workspaceId,
            boolean cacheHit,
            boolean fallbackUsed,
            long savedTokens,
            double savedCostUsd,
            long savedLatencyMs) {
        try {
            RMap<String, String> metrics = redisClient.getMap(metricsKey(workspaceId));
            incrementCounter(metrics, "total_requests", 1L);
            if (cacheHit) {
                incrementCounter(metrics, "cache_hits", 1L);
                incrementCounter(metrics, "saved_tokens", Math.max(0L, savedTokens));
                incrementCounter(metrics, "saved_latency_ms", Math.max(0L, savedLatencyMs));
                long nanoCost = Math.round(Math.max(0.0, savedCostUsd) * MICRO_DOLLARS_SCALE);
                incrementCounter(metrics, "saved_cost_nano", nanoCost);
            } else {
                incrementCounter(metrics, "cache_misses", 1L);
            }
            if (fallbackUsed) {
                incrementCounter(metrics, "fallback_count", 1L);
            }
        } catch (RuntimeException exception) {
            log.warn("Failed to record Redis proxy metrics: {}", exception.getMessage());
        }
    }

    public ProxyGatewayStats getStats(@NonNull String workspaceId) {
        try {
            RMap<String, String> metrics = redisClient.getMap(metricsKey(workspaceId));
            Map<String, String> raw = metrics.readAllMap();
            long total = parseLong(raw.get("total_requests"));
            long hits = parseLong(raw.get("cache_hits"));
            long misses = parseLong(raw.get("cache_misses"));
            long fallbacks = parseLong(raw.get("fallback_count"));
            long savedTokens = parseLong(raw.get("saved_tokens"));
            long savedLatencyMs = parseLong(raw.get("saved_latency_ms"));
            long savedCostNano = parseLong(raw.get("saved_cost_nano"));

            double hitRate = total > 0 ? (double) hits / total : 0.0;
            double avgSavedLatency = hits > 0 ? (double) savedLatencyMs / hits : 0.0;

            return ProxyGatewayStats.builder()
                    .totalRequests(total)
                    .cacheHits(hits)
                    .cacheMisses(misses)
                    .cacheHitRate(hitRate)
                    .fallbackCount(fallbacks)
                    .savedCostUsd(savedCostNano / MICRO_DOLLARS_SCALE)
                    .savedTokens(savedTokens)
                    .avgSavedLatencyMs(avgSavedLatency)
                    .build();
        } catch (RuntimeException exception) {
            log.warn("Failed to read Redis proxy stats: {}", exception.getMessage());
            return ProxyGatewayStats.builder().build();
        }
    }

    private static void incrementCounter(RMap<String, String> map, String field, long delta) {
        long current = parseLong(map.get(field));
        map.put(field, String.valueOf(current + delta));
    }

    private static long parseLong(String value) {
        if (StringUtils.isBlank(value)) return 0L;
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }

    private static String normalizeMessages(List<Message> messages) {
        if (messages == null || messages.isEmpty()) return "";
        StringBuilder sb = new StringBuilder();
        for (Message msg : messages) {
            String role = msg.role() != null ? msg.role().name().toLowerCase(Locale.ROOT) : "user";
            String content = extractMessageText(msg);
            sb.append(role).append(":").append(content.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " "))
                    .append("\n");
        }
        return sb.toString().trim();
    }

    private static String extractMessageText(Message msg) {
        if (msg instanceof SystemMessage s) return StringUtils.defaultString(s.content());
        if (msg instanceof dev.langchain4j.model.openai.internal.chat.AssistantMessage a) {
            return StringUtils.defaultString(a.content());
        }
        if (msg instanceof UserMessage u && u.content() != null) {
            return u.content().toString();
        }
        return JsonUtils.writeValueAsString(msg);
    }

    static double trigramCosineSimilarity(String a, String b) {
        if (StringUtils.isEmpty(a) || StringUtils.isEmpty(b)) return 0.0;
        if (a.equals(b)) return 1.0;
        if (a.length() < 3 || b.length() < 3) return a.equalsIgnoreCase(b) ? 1.0 : 0.0;

        Map<String, Integer> vecA = buildTrigrams(a);
        Map<String, Integer> vecB = buildTrigrams(b);

        double dot = 0.0;
        double normA = 0.0;
        double normB = 0.0;

        for (Map.Entry<String, Integer> e : vecA.entrySet()) {
            normA += (double) e.getValue() * e.getValue();
            Integer bVal = vecB.get(e.getKey());
            if (bVal != null) {
                dot += (double) e.getValue() * bVal;
            }
        }
        for (Integer bVal : vecB.values()) {
            normB += (double) bVal * bVal;
        }
        if (normA == 0.0 || normB == 0.0) return 0.0;
        return dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    private static Map<String, Integer> buildTrigrams(String s) {
        Map<String, Integer> map = new HashMap<>();
        for (int i = 0; i <= s.length() - 3; i++) {
            String tri = s.substring(i, i + 3);
            map.merge(tri, 1, Integer::sum);
        }
        return map;
    }

    private static String exactBucketKey(String workspaceId, String hash) {
        return "stellar:proxy:exact:%s:%s".formatted(workspaceId, hash);
    }

    private static String semanticIndexKey(String workspaceId, String model, String temp) {
        return "stellar:proxy:sem:%s:%s".formatted(workspaceId, sha256(model + "|" + temp));
    }

    private static String metricsKey(String workspaceId) {
        return "stellar:proxy:metrics:%s".formatted(workspaceId);
    }

    private static String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
