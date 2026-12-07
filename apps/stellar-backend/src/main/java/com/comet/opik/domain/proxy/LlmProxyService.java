package com.comet.opik.domain.proxy;

import com.comet.opik.api.GuardrailSandboxResponse;
import com.comet.opik.api.ProxyGatewayStats;
import com.comet.opik.api.Source;
import com.comet.opik.api.Span;
import com.comet.opik.api.Trace;
import com.comet.opik.api.Visibility;
import com.comet.opik.domain.IdGenerator;
import com.comet.opik.domain.ProjectService;
import com.comet.opik.domain.SpanService;
import com.comet.opik.domain.SpanType;
import com.comet.opik.domain.TraceService;
import com.comet.opik.domain.cost.CostService;
import com.comet.opik.domain.guardrails.LocalGuardrailsEngine;
import com.comet.opik.domain.llm.ChatCompletionService;
import com.comet.opik.domain.llm.LlmProviderFactory;
import com.comet.opik.domain.llm.langchain4j.OpikUserMessage;
import com.comet.opik.infrastructure.auth.RequestContext;
import com.comet.opik.utils.AsyncUtils;
import com.comet.opik.utils.ChunkedOutputHandlers;
import com.comet.opik.utils.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import dev.langchain4j.model.openai.internal.chat.AssistantMessage;
import dev.langchain4j.model.openai.internal.chat.ChatCompletionChoice;
import dev.langchain4j.model.openai.internal.chat.ChatCompletionRequest;
import dev.langchain4j.model.openai.internal.chat.ChatCompletionResponse;
import dev.langchain4j.model.openai.internal.chat.Message;
import dev.langchain4j.model.openai.internal.chat.SystemMessage;
import dev.langchain4j.model.openai.internal.chat.UserMessage;
import dev.langchain4j.model.openai.internal.shared.Usage;
import io.dropwizard.jersey.errors.ErrorMessage;
import jakarta.inject.Inject;
import jakarta.inject.Provider;
import jakarta.inject.Singleton;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.ServerErrorException;
import jakarta.ws.rs.WebApplicationException;
import lombok.Builder;
import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.glassfish.jersey.server.ChunkedOutput;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

@Slf4j
@Singleton
public class LlmProxyService {

    private final ChatCompletionService chatCompletionService;
    private final LlmProviderFactory llmProviderFactory;
    private final ProxyCacheService cacheService;
    private final TraceService traceService;
    private final SpanService spanService;
    private final IdGenerator idGenerator;
    private final LocalGuardrailsEngine guardrailsEngine;
    private final Provider<RequestContext> requestContextProvider;

    @Inject
    public LlmProxyService(
            @NonNull ChatCompletionService chatCompletionService,
            @NonNull LlmProviderFactory llmProviderFactory,
            @NonNull ProxyCacheService cacheService,
            @NonNull TraceService traceService,
            @NonNull SpanService spanService,
            @NonNull IdGenerator idGenerator,
            @NonNull LocalGuardrailsEngine guardrailsEngine,
            @NonNull Provider<RequestContext> requestContextProvider) {
        this.chatCompletionService = chatCompletionService;
        this.llmProviderFactory = llmProviderFactory;
        this.cacheService = cacheService;
        this.traceService = traceService;
        this.spanService = spanService;
        this.idGenerator = idGenerator;
        this.guardrailsEngine = guardrailsEngine;
        this.requestContextProvider = requestContextProvider;
    }

    @Builder(toBuilder = true)
    public record ProxyOptions(
            String projectName,
            boolean cacheEnabled,
            boolean semanticCache,
            String fallbackModel) {
    }

    @Builder(toBuilder = true)
    public record ProxyCompletionResult(
            ChatCompletionResponse response,
            boolean cacheHit,
            String cacheType,
            boolean fallbackUsed,
            String usedModel,
            String provider,
            long latencyMs,
            double savedCostUsd,
            UUID traceId) {
    }

    @Builder(toBuilder = true)
    public record ProxyStreamResult(
            ChunkedOutput<String> output,
            boolean cacheHit,
            String cacheType,
            boolean fallbackUsed,
            String usedModel,
            String provider,
            long latencyMs,
            double savedCostUsd,
            UUID traceId) {
    }

    public ProxyGatewayStats getStats(@NonNull String workspaceId) {
        return cacheService.getStats(workspaceId);
    }

    public ProxyCompletionResult executeCompletion(
            @NonNull ChatCompletionRequest request,
            @NonNull ProxyOptions options) {
        if (StringUtils.isBlank(request.model())) {
            throw new BadRequestException("model must be specified");
        }

        RequestSnapshot caller = captureRequestContext();
        ChatCompletionRequest guardedRequest = applyGatewayGuardrails(caller.workspaceId(), request);
        String projectName = resolveProjectName(options.projectName());
        UUID traceId = idGenerator.generateId();
        Instant startTime = Instant.now();
        long startNano = System.nanoTime();

        if (options.cacheEnabled()) {
            Optional<ProxyCacheService.CacheLookupResult> cached = cacheService.lookup(
                    caller.workspaceId(), guardedRequest, options.semanticCache());
            if (cached.isPresent()) {
                ProxyCacheService.CacheLookupResult hit = cached.get();
                long latencyMs = Math.max(1L, (System.nanoTime() - startNano) / 1_000_000L);
                Instant endTime = Instant.now();
                double savedCost = hit.entry().estimatedCostUsd();
                long savedTokens = hit.entry().totalTokens();
                long savedLatency = Math.max(0L, hit.entry().latencyMs() - latencyMs);

                cacheService.recordRequest(
                        caller.workspaceId(),
                        true,
                        false,
                        savedTokens,
                        savedCost,
                        savedLatency);

                logGatewayTraceAsync(
                        caller,
                        projectName,
                        traceId,
                        guardedRequest,
                        hit.response(),
                        hit.entry().actualModel(),
                        hit.entry().provider(),
                        startTime,
                        endTime,
                        null,
                        true,
                        hit.hitType(),
                        false,
                        savedCost,
                        BigDecimal.ZERO);

                return ProxyCompletionResult.builder()
                        .response(hit.response())
                        .cacheHit(true)
                        .cacheType(hit.hitType())
                        .fallbackUsed(false)
                        .usedModel(hit.entry().actualModel())
                        .provider(hit.entry().provider())
                        .latencyMs(latencyMs)
                        .savedCostUsd(savedCost)
                        .traceId(traceId)
                        .build();
            }
        }

        String usedModel = guardedRequest.model();
        boolean fallbackUsed = false;
        ChatCompletionResponse response;

        try {
            response = chatCompletionService.create(guardedRequest, caller.workspaceId());
        } catch (RuntimeException primaryError) {
            if (shouldAttemptFallback(primaryError, options.fallbackModel(), guardedRequest.model())) {
                log.warn("Primary gateway model '{}' failed ({}), falling back to '{}'",
                        guardedRequest.model(), primaryError.getMessage(), options.fallbackModel());
                fallbackUsed = true;
                usedModel = options.fallbackModel().trim();
                var fallbackRequest = ChatCompletionRequest.builder().from(guardedRequest).model(usedModel).build();
                response = chatCompletionService.create(fallbackRequest, caller.workspaceId());
            } else {
                throw primaryError;
            }
        }

        Instant endTime = Instant.now();
        long latencyMs = Math.max(1L, (System.nanoTime() - startNano) / 1_000_000L);
        var resolvedModel = llmProviderFactory.getResolvedModelInfo(usedModel);
        Map<String, Integer> usageMap = extractUsageMap(response.usage());
        BigDecimal cost = CostService.calculateCost(resolvedModel.actualModel(), resolvedModel.provider(), usageMap, null);
        long totalTokens = usageMap.getOrDefault("total_tokens", 0);
        double costUsd = cost != null ? cost.doubleValue() : 0.0;

        cacheService.recordRequest(caller.workspaceId(), false, fallbackUsed, 0L, 0.0, 0L);

        if (options.cacheEnabled()) {
            cacheService.store(
                    caller.workspaceId(),
                    guardedRequest,
                    response,
                    resolvedModel.actualModel(),
                    resolvedModel.provider(),
                    totalTokens,
                    costUsd,
                    latencyMs);
        }

        logGatewayTraceAsync(
                caller,
                projectName,
                traceId,
                guardedRequest,
                response,
                resolvedModel.actualModel(),
                resolvedModel.provider(),
                startTime,
                endTime,
                null,
                false,
                null,
                fallbackUsed,
                0.0,
                cost);

        return ProxyCompletionResult.builder()
                .response(response)
                .cacheHit(false)
                .fallbackUsed(fallbackUsed)
                .usedModel(resolvedModel.actualModel())
                .provider(resolvedModel.provider())
                .latencyMs(latencyMs)
                .savedCostUsd(0.0)
                .traceId(traceId)
                .build();
    }

    public ProxyStreamResult executeStreamingCompletion(
            @NonNull ChatCompletionRequest request,
            @NonNull ProxyOptions options) {
        if (StringUtils.isBlank(request.model())) {
            throw new BadRequestException("model must be specified");
        }

        RequestSnapshot caller = captureRequestContext();
        ChatCompletionRequest guardedRequest = applyGatewayGuardrails(caller.workspaceId(), request);
        String projectName = resolveProjectName(options.projectName());
        UUID traceId = idGenerator.generateId();
        Instant startTime = Instant.now();
        long startNano = System.nanoTime();
        var chunkedOutput = new ChunkedOutput<String>(String.class, "\n\n");

        if (options.cacheEnabled()) {
            Optional<ProxyCacheService.CacheLookupResult> cached = cacheService.lookup(
                    caller.workspaceId(), guardedRequest, options.semanticCache());
            if (cached.isPresent()) {
                ProxyCacheService.CacheLookupResult hit = cached.get();
                long latencyMs = Math.max(1L, (System.nanoTime() - startNano) / 1_000_000L);
                double savedCost = hit.entry().estimatedCostUsd();
                long savedTokens = hit.entry().totalTokens();
                long savedLatency = Math.max(0L, hit.entry().latencyMs() - latencyMs);

                cacheService.recordRequest(caller.workspaceId(), true, false, savedTokens, savedCost, savedLatency);

                replayCachedSse(chunkedOutput, hit.response(), hit.entry().actualModel());

                logGatewayTraceAsync(
                        caller,
                        projectName,
                        traceId,
                        guardedRequest,
                        hit.response(),
                        hit.entry().actualModel(),
                        hit.entry().provider(),
                        startTime,
                        Instant.now(),
                        null,
                        true,
                        hit.hitType(),
                        false,
                        savedCost,
                        BigDecimal.ZERO);

                return ProxyStreamResult.builder()
                        .output(chunkedOutput)
                        .cacheHit(true)
                        .cacheType(hit.hitType())
                        .fallbackUsed(false)
                        .usedModel(hit.entry().actualModel())
                        .provider(hit.entry().provider())
                        .latencyMs(latencyMs)
                        .savedCostUsd(savedCost)
                        .traceId(traceId)
                        .build();
            }
        }

        String usedModel = guardedRequest.model();
        boolean fallbackUsed = false;
        var resolvedModel = llmProviderFactory.getResolvedModelInfo(usedModel);

        ChunkedOutputHandlers trackingHandlers = new TrackingChunkedOutputHandlers(
                chunkedOutput,
                caller,
                projectName,
                traceId,
                guardedRequest,
                options,
                resolvedModel.actualModel(),
                resolvedModel.provider(),
                startTime,
                startNano,
                false);

        try {
            chatCompletionService.createAndStreamResponse(guardedRequest, caller.workspaceId(), trackingHandlers);
        } catch (RuntimeException primaryError) {
            if (shouldAttemptFallback(primaryError, options.fallbackModel(), guardedRequest.model())) {
                log.warn("Primary streaming model '{}' failed ({}), falling back to '{}'",
                        guardedRequest.model(), primaryError.getMessage(), options.fallbackModel());
                fallbackUsed = true;
                usedModel = options.fallbackModel().trim();
                resolvedModel = llmProviderFactory.getResolvedModelInfo(usedModel);
                var fallbackRequest = ChatCompletionRequest.builder().from(guardedRequest).model(usedModel).build();
                ChunkedOutputHandlers fallbackHandlers = new TrackingChunkedOutputHandlers(
                        chunkedOutput,
                        caller,
                        projectName,
                        traceId,
                        fallbackRequest,
                        options,
                        resolvedModel.actualModel(),
                        resolvedModel.provider(),
                        startTime,
                        startNano,
                        true);
                chatCompletionService.createAndStreamResponse(fallbackRequest, caller.workspaceId(), fallbackHandlers);
            } else {
                throw primaryError;
            }
        }

        return ProxyStreamResult.builder()
                .output(chunkedOutput)
                .cacheHit(false)
                .fallbackUsed(fallbackUsed)
                .usedModel(resolvedModel.actualModel())
                .provider(resolvedModel.provider())
                .latencyMs(0L)
                .savedCostUsd(0.0)
                .traceId(traceId)
                .build();
    }

    private void replayCachedSse(
            ChunkedOutput<String> chunkedOutput,
            ChatCompletionResponse cachedResponse,
            String actualModel) {
        Schedulers.boundedElastic().schedule(() -> {
            try {
                String content = Optional.ofNullable(cachedResponse.choices())
                        .filter(c -> !c.isEmpty())
                        .map(c -> c.getFirst().message())
                        .map(AssistantMessage::content)
                        .orElse("");

                ObjectNode chunk = JsonUtils.createObjectNode();
                chunk.put("id", Optional.ofNullable(cachedResponse.id()).orElse("chatcmpl-cached"));
                chunk.put("object", "chat.completion.chunk");
                chunk.put("created", Instant.now().getEpochSecond());
                chunk.put("model", StringUtils.defaultString(actualModel));

                ObjectNode delta = JsonUtils.createObjectNode();
                delta.put("role", "assistant");
                delta.put("content", content);

                ObjectNode choice = JsonUtils.createObjectNode();
                choice.put("index", 0);
                choice.set("delta", delta);
                choice.put("finish_reason", "stop");

                ArrayNode choices = chunk.putArray("choices");
                choices.add(choice);

                chunkedOutput.write("data: " + JsonUtils.writeValueAsString(chunk));
                chunkedOutput.write("data: [DONE]");
                chunkedOutput.close();
            } catch (Exception e) {
                log.warn("Failed replaying cached SSE chunk: {}", e.getMessage());
            }
        });
    }

    private final class TrackingChunkedOutputHandlers extends ChunkedOutputHandlers {

        private final RequestSnapshot caller;
        private final String projectName;
        private final UUID traceId;
        private final ChatCompletionRequest request;
        private final ProxyOptions options;
        private final String actualModel;
        private final String provider;
        private final Instant startTime;
        private final long startNano;
        private final boolean fallbackUsed;
        private final StringBuilder accumulatedContent = new StringBuilder();
        private final AtomicReference<Double> ttftMs = new AtomicReference<>(null);
        private final AtomicReference<Usage> lastUsage = new AtomicReference<>(null);

        private TrackingChunkedOutputHandlers(
                ChunkedOutput<String> chunkedOutput,
                RequestSnapshot caller,
                String projectName,
                UUID traceId,
                ChatCompletionRequest request,
                ProxyOptions options,
                String actualModel,
                String provider,
                Instant startTime,
                long startNano,
                boolean fallbackUsed) {
            super(chunkedOutput);
            this.caller = caller;
            this.projectName = projectName;
            this.traceId = traceId;
            this.request = request;
            this.options = options;
            this.actualModel = actualModel;
            this.provider = provider;
            this.startTime = startTime;
            this.startNano = startNano;
            this.fallbackUsed = fallbackUsed;
        }

        @Override
        public void handleMessage(@NonNull Object item) {
            super.handleMessage(item);
            if (item instanceof ChatCompletionResponse responseChunk) {
                if (responseChunk.usage() != null) {
                    lastUsage.set(responseChunk.usage());
                }
                if (responseChunk.choices() != null && !responseChunk.choices().isEmpty()) {
                    var choice = responseChunk.choices().getFirst();
                    String deltaText = choice.delta() != null ? choice.delta().content() : null;
                    if (StringUtils.isEmpty(deltaText) && choice.message() != null) {
                        deltaText = choice.message().content();
                    }
                    if (StringUtils.isNotEmpty(deltaText)) {
                        ttftMs.compareAndSet(null, (System.nanoTime() - startNano) / 1_000_000.0);
                        accumulatedContent.append(deltaText);
                    }
                }
            }
        }

        @Override
        public void handleClose() {
            super.handleClose();
            Instant endTime = Instant.now();
            long latencyMs = Math.max(1L, (System.nanoTime() - startNano) / 1_000_000L);

            ChatCompletionResponse syntheticResponse = ChatCompletionResponse.builder()
                    .id("chatcmpl-" + traceId)
                    .model(actualModel)
                    .choices(List.of(ChatCompletionChoice.builder()
                            .index(0)
                            .message(AssistantMessage.builder().content(accumulatedContent.toString()).build())
                            .build()))
                    .usage(lastUsage.get())
                    .build();

            Map<String, Integer> usageMap = extractUsageMap(lastUsage.get());
            BigDecimal cost = CostService.calculateCost(actualModel, provider, usageMap, null);
            long totalTokens = usageMap.getOrDefault("total_tokens", 0);
            double costUsd = cost != null ? cost.doubleValue() : 0.0;

            cacheService.recordRequest(caller.workspaceId(), false, fallbackUsed, 0L, 0.0, 0L);

            if (options.cacheEnabled() && accumulatedContent.length() > 0) {
                cacheService.store(
                        caller.workspaceId(),
                        request,
                        syntheticResponse,
                        actualModel,
                        provider,
                        totalTokens,
                        costUsd,
                        latencyMs);
            }

            logGatewayTraceAsync(
                    caller,
                    projectName,
                    traceId,
                    request,
                    syntheticResponse,
                    actualModel,
                    provider,
                    startTime,
                    endTime,
                    ttftMs.get(),
                    false,
                    null,
                    fallbackUsed,
                    0.0,
                    cost);
        }

        @Override
        public void handleError(@NonNull ErrorMessage errorMessage) {
            super.handleError(errorMessage);
            cacheService.recordRequest(caller.workspaceId(), false, fallbackUsed, 0L, 0.0, 0L);
        }
    }

    private void logGatewayTraceAsync(
            RequestSnapshot caller,
            String projectName,
            UUID traceId,
            ChatCompletionRequest request,
            ChatCompletionResponse response,
            String actualModel,
            String provider,
            Instant startTime,
            Instant endTime,
            Double ttftMs,
            boolean cacheHit,
            String cacheType,
            boolean fallbackUsed,
            double savedCostUsd,
            BigDecimal actualCost) {
        Mono.fromRunnable(() -> {
            try {
                JsonNode inputNode = guardrailsEngine.redactJsonNode(caller.workspaceId(), buildInputJson(request));
                JsonNode outputNode = guardrailsEngine.redactJsonNode(caller.workspaceId(), buildOutputJson(response));
                ObjectNode metadata = JsonUtils.createObjectNode();
                metadata.put("via", "stellar-proxy");
                metadata.put("cache_hit", cacheHit);
                if (cacheType != null) {
                    metadata.put("cache_type", cacheType);
                }
                metadata.put("fallback_used", fallbackUsed);
                metadata.put("saved_cost_usd", savedCostUsd);

                Map<String, Integer> spanUsage = extractUsageMap(response.usage());
                Map<String, Long> traceUsage = new HashMap<>();
                spanUsage.forEach((k, v) -> traceUsage.put(k, v.longValue()));

                String spanName = cacheHit
                        ? "proxy.chat.completions (cache hit)"
                        : "proxy.chat.completions";

                Trace trace = Trace.builder()
                        .id(traceId)
                        .projectName(projectName)
                        .name(spanName)
                        .startTime(startTime)
                        .endTime(endTime)
                        .input(inputNode)
                        .output(outputNode)
                        .metadata(metadata)
                        .ttft(ttftMs)
                        .source(Source.SDK)
                        .build();

                UUID createdTraceId = traceService.create(trace)
                        .contextWrite(ctx -> AsyncUtils.setRequestContext(
                                ctx, caller.workspaceId(), caller.userName(), Visibility.PRIVATE)
                                .put(RequestContext.WORKSPACE_NAME, caller.workspaceName()))
                        .block();

                Span span = Span.builder()
                        .id(idGenerator.generateId())
                        .traceId(createdTraceId != null ? createdTraceId : traceId)
                        .projectName(projectName)
                        .name(actualModel != null ? actualModel : "llm.completion")
                        .type(SpanType.llm)
                        .startTime(startTime)
                        .endTime(endTime)
                        .input(inputNode)
                        .output(outputNode)
                        .metadata(metadata)
                        .model(actualModel)
                        .provider(provider)
                        .usage(spanUsage.isEmpty() ? null : spanUsage)
                        .totalEstimatedCost(cacheHit ? BigDecimal.ZERO : actualCost)
                        .ttft(ttftMs)
                        .source(Source.SDK)
                        .build();

                spanService.create(span)
                        .contextWrite(ctx -> AsyncUtils.setRequestContext(
                                ctx, caller.workspaceId(), caller.userName(), Visibility.PRIVATE)
                                .put(RequestContext.WORKSPACE_NAME, caller.workspaceName()))
                        .block();
            } catch (RuntimeException e) {
                log.warn("Failed to asynchronously record gateway trace '{}': {}", traceId, e.getMessage());
            }
        }).subscribeOn(Schedulers.boundedElastic()).subscribe();
    }

    private ChatCompletionRequest applyGatewayGuardrails(String workspaceId, ChatCompletionRequest request) {
        if (request.messages() == null || request.messages().isEmpty()) {
            return request;
        }
        StringBuilder combined = new StringBuilder();
        for (Message msg : request.messages()) {
            combined.append(extractMessageText(msg)).append("\n");
        }
        GuardrailSandboxResponse check = guardrailsEngine.evaluateForGateway(workspaceId, combined.toString());
        if (check.blocked()) {
            String violations = check.results().stream()
                    .filter(r -> !r.passed())
                    .map(r -> r.validator() + ": " + r.detail())
                    .reduce((a, b) -> a + "; " + b)
                    .orElse("Guardrail violation");
            throw new BadRequestException("Blocked by Stellar Guardrail — " + violations);
        }
        if ("redact".equals(check.action()) && !check.passed()) {
            List<Message> redactedMessages = request.messages().stream()
                    .map(msg -> redactMessage(workspaceId, msg))
                    .toList();
            return ChatCompletionRequest.builder().from(request).messages(redactedMessages).build();
        }
        return request;
    }

    private Message redactMessage(String workspaceId, Message msg) {
        String raw = extractMessageText(msg);
        String redacted = guardrailsEngine.redactText(workspaceId, raw);
        if (msg instanceof SystemMessage) {
            return SystemMessage.builder().content(redacted).build();
        }
        if (msg instanceof AssistantMessage) {
            return AssistantMessage.builder().content(redacted).build();
        }
        return OpikUserMessage.builder().content(redacted).build();
    }

    private static String extractMessageText(Message msg) {
        if (msg instanceof SystemMessage s) return StringUtils.defaultString(s.content());
        if (msg instanceof AssistantMessage a) return StringUtils.defaultString(a.content());
        if (msg instanceof UserMessage u && u.content() != null) return u.content().toString();
        return JsonUtils.writeValueAsString(msg);
    }

    private RequestSnapshot captureRequestContext() {
        RequestContext ctx = requestContextProvider.get();
        return new RequestSnapshot(
                StringUtils.defaultIfBlank(ctx.getWorkspaceId(), ProjectService.DEFAULT_WORKSPACE_ID),
                StringUtils.defaultIfBlank(ctx.getWorkspaceName(), ProjectService.DEFAULT_WORKSPACE_NAME),
                StringUtils.defaultIfBlank(ctx.getUserName(), ProjectService.DEFAULT_USER));
    }

    private record RequestSnapshot(String workspaceId, String workspaceName, String userName) {
    }

    private static String resolveProjectName(String raw) {
        return StringUtils.isNotBlank(raw) ? raw.trim() : ProjectService.DEFAULT_PROJECT;
    }

    private static boolean shouldAttemptFallback(RuntimeException error, String fallbackModel, String primaryModel) {
        if (StringUtils.isBlank(fallbackModel) || fallbackModel.trim().equals(primaryModel)) {
            return false;
        }
        if (error instanceof WebApplicationException webEx) {
            int status = webEx.getResponse() != null ? webEx.getResponse().getStatus() : 500;
            return status == 429 || status >= 500;
        }
        return error instanceof ServerErrorException || error instanceof ClientErrorException;
    }

    private static Map<String, Integer> extractUsageMap(Usage usage) {
        Map<String, Integer> map = new HashMap<>();
        if (usage == null) return map;
        if (usage.promptTokens() != null) map.put("prompt_tokens", usage.promptTokens());
        if (usage.completionTokens() != null) map.put("completion_tokens", usage.completionTokens());
        if (usage.totalTokens() != null) map.put("total_tokens", usage.totalTokens());
        return map;
    }

    private static JsonNode buildInputJson(ChatCompletionRequest request) {
        ObjectNode node = JsonUtils.createObjectNode();
        node.put("model", StringUtils.defaultString(request.model()));
        node.set("messages", JsonUtils.getMapper().valueToTree(request.messages()));
        return node;
    }

    private static JsonNode buildOutputJson(ChatCompletionResponse response) {
        ObjectNode node = JsonUtils.createObjectNode();
        node.set("choices", JsonUtils.getMapper().valueToTree(response.choices()));
        return node;
    }
}
