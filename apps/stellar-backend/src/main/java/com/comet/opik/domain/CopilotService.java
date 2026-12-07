package com.comet.opik.domain;

import com.comet.opik.api.CopilotRequest;
import com.comet.opik.api.CopilotResponse;
import com.comet.opik.api.CopilotResponse.StructuredFilter;
import com.comet.opik.api.CopilotStatusResponse;
import com.comet.opik.api.CopilotStatusResponse.ProviderModelOption;
import com.comet.opik.api.LlmModelDefinition;
import com.comet.opik.api.LlmProvider;
import com.comet.opik.api.ProviderApiKey;
import com.comet.opik.api.Span;
import com.comet.opik.api.Trace;
import com.comet.opik.domain.llm.ChatCompletionService;
import com.comet.opik.domain.llm.LlmProviderFactory;
import com.comet.opik.domain.llm.langchain4j.OpikUserMessage;
import com.comet.opik.infrastructure.OpikConfiguration;
import com.comet.opik.infrastructure.auth.RequestContext;
import com.comet.opik.infrastructure.llm.LlmModelRegistryService;
import com.comet.opik.utils.AsyncUtils;
import com.comet.opik.utils.ChunkedOutputHandlers;
import com.comet.opik.utils.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.langchain4j.model.openai.internal.chat.AssistantMessage;
import dev.langchain4j.model.openai.internal.chat.ChatCompletionRequest;
import dev.langchain4j.model.openai.internal.chat.Message;
import dev.langchain4j.model.openai.internal.chat.SystemMessage;
import jakarta.inject.Inject;
import jakarta.inject.Provider;
import jakarta.inject.Singleton;
import jakarta.ws.rs.BadRequestException;
import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.collections4.CollectionUtils;
import org.apache.commons.lang3.StringUtils;
import org.glassfish.jersey.server.ChunkedOutput;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Singleton
public class CopilotService {

    private static final int MAX_CONTEXT_SNIPPET_CHARS = 1200;
    private static final int MAX_SPANS_IN_CONTEXT = 20;
    private static final int MAX_RECENT_TRACES_IN_CONTEXT = 5;
    private static final int MAX_MODELS_PER_CLOUD_PROVIDER = 12;

    private static final Pattern JSON_FENCE_PATTERN = Pattern.compile(
            "```(?:json)?\\s*([\\[{].*?[\\]}])\\s*```",
            Pattern.DOTALL | Pattern.CASE_INSENSITIVE);

    private final OpikConfiguration config;
    private final LlmProviderApiKeyService llmProviderApiKeyService;
    private final LlmModelRegistryService llmModelRegistryService;
    private final LlmProviderFactory llmProviderFactory;
    private final ChatCompletionService chatCompletionService;
    private final TraceService traceService;
    private final SpanService spanService;
    private final Provider<RequestContext> requestContextProvider;
    private final ObjectMapper objectMapper;

    @Inject
    public CopilotService(
            @NonNull OpikConfiguration config,
            @NonNull LlmProviderApiKeyService llmProviderApiKeyService,
            @NonNull LlmModelRegistryService llmModelRegistryService,
            @NonNull LlmProviderFactory llmProviderFactory,
            @NonNull ChatCompletionService chatCompletionService,
            @NonNull TraceService traceService,
            @NonNull SpanService spanService,
            @NonNull Provider<RequestContext> requestContextProvider) {
        this.config = config;
        this.llmProviderApiKeyService = llmProviderApiKeyService;
        this.llmModelRegistryService = llmModelRegistryService;
        this.llmProviderFactory = llmProviderFactory;
        this.chatCompletionService = chatCompletionService;
        this.traceService = traceService;
        this.spanService = spanService;
        this.requestContextProvider = requestContextProvider;
        this.objectMapper = JsonUtils.getMapper();
    }

    public boolean isOllieEnabled() {
        return config.getServiceToggles() != null && config.getServiceToggles().isOllieEnabled();
    }

    public CopilotStatusResponse getStatus(@NonNull String workspaceId) {
        boolean enabled = isOllieEnabled();
        List<ProviderModelOption> models = discoverAvailableModels(workspaceId);
        return CopilotStatusResponse.builder()
                .enabled(enabled)
                .hasConfiguredProvider(!models.isEmpty())
                .defaultModel(models.isEmpty() ? null : models.getFirst().model())
                .availableModels(models)
                .build();
    }

    public CopilotResponse chat(@NonNull CopilotRequest request, @NonNull String workspaceId) {
        ensureEnabled();
        String model = resolveModel(request.model(), workspaceId);
        String mode = normalizeMode(request.mode());
        var resolvedModelInfo = llmProviderFactory.getResolvedModelInfo(model);
        var completionRequest = buildCompletionRequest(request, mode, model, false);

        var completionResponse = chatCompletionService.create(completionRequest, workspaceId);
        String rawAnswer = Optional.ofNullable(completionResponse.choices())
                .filter(c -> !c.isEmpty())
                .map(c -> c.getFirst().message())
                .map(AssistantMessage::content)
                .orElse("");

        return buildStructuredResponse(rawAnswer, mode, resolvedModelInfo.actualModel(), resolvedModelInfo.provider());
    }

    public LlmProviderFactory.ResolvedModelInfo streamChat(
            @NonNull CopilotRequest request,
            @NonNull String workspaceId,
            @NonNull ChunkedOutput<String> chunkedOutput) {
        ensureEnabled();
        String model = resolveModel(request.model(), workspaceId);
        String mode = normalizeMode(request.mode());
        var resolvedModelInfo = llmProviderFactory.getResolvedModelInfo(model);
        var completionRequest = buildCompletionRequest(request, mode, model, true);

        chatCompletionService.createAndStreamResponse(
                completionRequest,
                workspaceId,
                new ChunkedOutputHandlers(chunkedOutput));

        return resolvedModelInfo;
    }

    private void ensureEnabled() {
        if (!isOllieEnabled()) {
            throw new BadRequestException("Ollie Copilot is disabled by workspace configuration (TOGGLE_OLLIE_ENABLED=false).");
        }
    }

    private String normalizeMode(String rawMode) {
        if (StringUtils.isBlank(rawMode)) {
            return "chat";
        }
        return switch (rawMode.trim().toLowerCase()) {
            case "rca", "nl_filter", "generate_tests", "chat" -> rawMode.trim().toLowerCase();
            default -> "chat";
        };
    }

    private String resolveModel(String requestedModel, String workspaceId) {
        if (StringUtils.isNotBlank(requestedModel)) {
            return requestedModel.trim();
        }
        List<ProviderModelOption> available = discoverAvailableModels(workspaceId);
        if (available.isEmpty()) {
            throw new BadRequestException(
                    "No LLM provider is configured in this workspace. Configure Ollama, OpenAI, Anthropic, or Gemini in Settings -> AI Providers to use Ollie Copilot.");
        }
        return available.getFirst().model();
    }

    private List<ProviderModelOption> discoverAvailableModels(String workspaceId) {
        List<ProviderApiKey> keys = llmProviderApiKeyService.find(workspaceId).content();
        if (CollectionUtils.isEmpty(keys)) {
            return List.of();
        }

        // Prioritize local Ollama first, then Custom LLM, then cloud providers
        List<ProviderApiKey> sortedKeys = keys.stream()
                .sorted(Comparator.comparingInt(k -> providerPriority(k.provider())))
                .toList();

        Map<String, List<LlmModelDefinition>> registry = llmModelRegistryService.getRegistry();
        Map<String, ProviderModelOption> deduped = new LinkedHashMap<>();

        for (ProviderApiKey key : sortedKeys) {
            LlmProvider provider = key.provider();
            if (provider.supportsProviderName()) {
                String configuredModels = Optional.ofNullable(key.configuration())
                        .map(c -> c.get("models"))
                        .map(Object::toString)
                        .orElse("");
                for (String entry : configuredModels.split(",")) {
                    String trimmed = entry.trim();
                    if (StringUtils.isNotBlank(trimmed) && !deduped.containsKey(trimmed)) {
                        String displayLabel = stripProviderPrefix(trimmed, key.providerName());
                        deduped.put(trimmed, ProviderModelOption.builder()
                                .model(trimmed)
                                .label(displayLabel)
                                .provider(provider.getValue())
                                .providerName(key.providerName())
                                .build());
                    }
                }
            } else {
                List<LlmModelDefinition> defs = registry.getOrDefault(provider.getValue(), List.of());
                int count = 0;
                for (LlmModelDefinition def : defs) {
                    if (count >= MAX_MODELS_PER_CLOUD_PROVIDER) {
                        break;
                    }
                    String modelId = StringUtils.isNotBlank(def.qualifiedName()) ? def.qualifiedName() : def.id();
                    if (StringUtils.isNotBlank(modelId) && !deduped.containsKey(modelId)) {
                        String label = StringUtils.isNotBlank(def.label()) ? def.label() : def.id();
                        deduped.put(modelId, ProviderModelOption.builder()
                                .model(modelId)
                                .label(label)
                                .provider(provider.getValue())
                                .providerName(key.name())
                                .build());
                        count++;
                    }
                }
            }
        }

        if (config.getFreeModel() != null && config.getFreeModel().isEnabled()
                && StringUtils.isNotBlank(config.getFreeModel().getModel())) {
            String freeModel = config.getFreeModel().getModel();
            deduped.putIfAbsent(freeModel, ProviderModelOption.builder()
                    .model(freeModel)
                    .label("Stellar Free Model")
                    .provider(LlmProvider.OPIK_FREE.getValue())
                    .build());
        }

        return new ArrayList<>(deduped.values());
    }

    private static int providerPriority(LlmProvider provider) {
        return switch (provider) {
            case OLLAMA -> 0;
            case CUSTOM_LLM -> 1;
            case OPEN_AI -> 2;
            case ANTHROPIC -> 3;
            case GEMINI -> 4;
            case OPEN_ROUTER -> 5;
            case VERTEX_AI -> 6;
            case BEDROCK -> 7;
            case OPIK_FREE -> 8;
        };
    }

    private static String stripProviderPrefix(String fullModel, String providerName) {
        String cleaned = fullModel;
        if (cleaned.startsWith("custom-llm/")) {
            cleaned = cleaned.substring("custom-llm/".length());
        } else if (cleaned.startsWith("ollama/")) {
            cleaned = cleaned.substring("ollama/".length());
        }
        if (StringUtils.isNotBlank(providerName) && cleaned.startsWith(providerName + "/")) {
            cleaned = cleaned.substring(providerName.length() + 1);
        }
        return cleaned;
    }

    private ChatCompletionRequest buildCompletionRequest(
            CopilotRequest request,
            String mode,
            String model,
            boolean stream) {
        String observabilityContext = buildObservabilityContext(request);
        String systemPrompt = buildSystemPrompt(mode, observabilityContext);

        List<Message> chatMessages = new ArrayList<>();
        chatMessages.add(SystemMessage.builder().content(systemPrompt).build());

        for (CopilotRequest.CopilotMessage msg : request.messages()) {
            String content = Optional.ofNullable(msg.content()).orElse("");
            String role = Optional.ofNullable(msg.role()).orElse("user").trim().toLowerCase();
            switch (role) {
                case "system" -> chatMessages.add(SystemMessage.builder().content(content).build());
                case "assistant" -> chatMessages.add(AssistantMessage.builder().content(content).build());
                default -> chatMessages.add(OpikUserMessage.builder().content(content).build());
            }
        }

        return ChatCompletionRequest.builder()
                .model(model)
                .messages(chatMessages)
                .temperature("nl_filter".equals(mode) ? 0.1 : 0.25)
                .stream(stream)
                .build();
    }

    private String buildObservabilityContext(CopilotRequest request) {
        StringBuilder sb = new StringBuilder();

        if (request.context() != null && !request.context().isNull()) {
            sb.append("### UI Context\n")
                    .append(truncate(request.context().toString(), MAX_CONTEXT_SNIPPET_CHARS))
                    .append("\n\n");
        }

        try {
            UUID resolvedTraceId = request.traceId();
            Span targetSpan = null;

            if (request.spanId() != null) {
                targetSpan = spanService.getById(request.spanId(), true)
                        .contextWrite(ctx -> AsyncUtils.setRequestContext(ctx, requestContextProvider))
                        .block();
                if (targetSpan != null && resolvedTraceId == null) {
                    resolvedTraceId = targetSpan.traceId();
                }
            }

            if (resolvedTraceId != null) {
                Trace trace = traceService.get(resolvedTraceId, true)
                        .contextWrite(ctx -> AsyncUtils.setRequestContext(ctx, requestContextProvider))
                        .block();
                List<Span> spans = spanService.getByTraceIds(Set.of(resolvedTraceId))
                        .contextWrite(ctx -> AsyncUtils.setRequestContext(ctx, requestContextProvider))
                        .take(MAX_SPANS_IN_CONTEXT)
                        .collectList()
                        .block();

                if (trace != null) {
                    appendTraceSummary(sb, trace);
                }
                if (targetSpan != null) {
                    sb.append("### Focused Span\n");
                    appendSpanSummary(sb, targetSpan);
                }
                if (CollectionUtils.isNotEmpty(spans)) {
                    sb.append("### Trace Spans (up to ").append(MAX_SPANS_IN_CONTEXT).append(")\n");
                    for (Span s : spans) {
                        appendSpanSummary(sb, s);
                    }
                }
            } else if (request.projectId() != null) {
                var recent = traceService.find(
                        1,
                        MAX_RECENT_TRACES_IN_CONTEXT,
                        TraceSearchCriteria.builder()
                                .projectId(request.projectId())
                                .truncate(true)
                                .stripAttachments(true)
                                .build())
                        .contextWrite(ctx -> AsyncUtils.setRequestContext(ctx, requestContextProvider))
                        .block();
                if (recent != null && CollectionUtils.isNotEmpty(recent.content())) {
                    sb.append("### Recent Project Traces\n");
                    for (Trace t : recent.content()) {
                        sb.append("- trace_id=").append(t.id())
                                .append(", name=").append(StringUtils.defaultString(t.name(), "unnamed"))
                                .append(", duration_ms=").append(t.duration())
                                .append(", cost=").append(t.totalEstimatedCost())
                                .append(", error=").append(t.errorInfo() != null ? t.errorInfo().exceptionType() + ": " + truncate(t.errorInfo().message(), 180) : "none")
                                .append("\n");
                    }
                    sb.append("\n");
                }
            }
        } catch (RuntimeException exception) {
            log.warn("Non-fatal error hydrating observability context for copilot: {}", exception.getMessage());
        }

        return sb.toString();
    }

    private static void appendTraceSummary(StringBuilder sb, Trace trace) {
        sb.append("### Trace Details\n")
                .append("- id: ").append(trace.id()).append("\n")
                .append("- name: ").append(StringUtils.defaultString(trace.name(), "unnamed")).append("\n")
                .append("- duration_ms: ").append(trace.duration()).append("\n")
                .append("- ttft_ms: ").append(trace.ttft()).append("\n")
                .append("- cost_usd: ").append(trace.totalEstimatedCost()).append("\n")
                .append("- usage: ").append(trace.usage()).append("\n");
        if (trace.errorInfo() != null) {
            sb.append("- error_type: ").append(trace.errorInfo().exceptionType()).append("\n")
                    .append("- error_message: ").append(truncate(trace.errorInfo().message(), 400)).append("\n")
                    .append("- traceback: ").append(truncate(trace.errorInfo().traceback(), 700)).append("\n");
        }
        if (trace.input() != null) {
            sb.append("- input: ").append(truncate(trace.input().toString(), MAX_CONTEXT_SNIPPET_CHARS)).append("\n");
        }
        if (trace.output() != null) {
            sb.append("- output: ").append(truncate(trace.output().toString(), MAX_CONTEXT_SNIPPET_CHARS)).append("\n");
        }
        if (CollectionUtils.isNotEmpty(trace.feedbackScores())) {
            sb.append("- feedback_scores: ").append(trace.feedbackScores()).append("\n");
        }
        sb.append("\n");
    }

    private static void appendSpanSummary(StringBuilder sb, Span span) {
        sb.append("- span_id=").append(span.id())
                .append(", parent=").append(span.parentSpanId())
                .append(", name=").append(StringUtils.defaultString(span.name(), "unnamed"))
                .append(", type=").append(span.type())
                .append(", model=").append(span.model())
                .append(", duration_ms=").append(span.duration())
                .append(", cost=").append(span.totalEstimatedCost());
        if (span.errorInfo() != null) {
            sb.append(", ERROR=").append(span.errorInfo().exceptionType())
                    .append(": ").append(truncate(span.errorInfo().message(), 240));
        }
        sb.append("\n");
    }

    private String buildSystemPrompt(String mode, String observabilityContext) {
        String modeInstructions = switch (mode) {
            case "nl_filter" -> """
                    You translate natural-language trace search requests into structured Stellar trace filters.
                    Valid filter fields:
                    - duration (type: "duration", operators: ">", ">=", "<", "<=", "=", value in SECONDS string e.g. "3")
                    - error_info (type: "errors", operators: "is_not_empty", "is_empty", value: "")
                    - total_estimated_cost (type: "cost", operators: ">", ">=", "<", "<=", "=", value in USD string e.g. "0.05")
                    - name (type: "string", operators: "contains", "not_contains", "=", "!=", "starts_with", value: string)
                    - input (type: "string", operators: "contains", "not_contains", "=", value: string)
                    - output (type: "string", operators: "contains", "not_contains", "=", value: string)
                    - tags (type: "list", operators: "contains", "not_contains", value: string)
                    - model (type: "string", operators: "contains", "=", value: string)
                    Always reply with a short explanation followed by a ```json block in this exact schema:
                    {"filters":[{"field":"duration","type":"duration","operator":">","value":"3"}]}
                    """;
            case "rca" -> """
                    You are Ollie, an expert AI observability root-cause analyst for Stellar (Opik).
                    Inspect the provided trace, spans, error tracebacks, latencies, and feedback scores.
                    Provide:
                    1. **Root Cause**: clear diagnosis citing exact span IDs/names or error messages.
                    2. **Suggested Fix**: concrete prompt, model parameter, tool schema, or code fix.
                    If applicable, end with a ```json block:
                    {"affected_span_id":"<uuid-if-known>","suggested_fix":"<one-line summary>"}
                    """;
            case "generate_tests" -> """
                    You are Ollie, an AI evaluation test generator for Stellar.
                    Synthesize diverse, realistic edge-case evaluation test items grounded in the trace or prompt context.
                    Return clear Markdown summary plus a ```json block:
                    {"test_cases":[{"input":"...","expected_behavior":"...","edge_case":"..."}]}
                    """;
            default -> """
                    You are Ollie, the self-hosted AI Observability Copilot inside Stellar.
                    Help the user investigate traces, diagnose LLM latency/cost/quality issues, and write better prompts and evals.
                    Be concise, ground every claim in the supplied trace/project context, and never invent unverified metrics.
                    """;
        };

        if (StringUtils.isBlank(observabilityContext)) {
            return modeInstructions;
        }
        return modeInstructions + "\n\n## Workspace Observability Context\n" + observabilityContext;
    }

    private CopilotResponse buildStructuredResponse(
            String rawAnswer,
            String mode,
            String actualModel,
            String provider) {
        List<StructuredFilter> parsedFilters = null;
        String affectedSpanId = null;
        String suggestedFix = null;
        List<Map<String, Object>> testCases = null;

        Optional<JsonNode> jsonNodeOpt = extractJsonNode(rawAnswer);
        if (jsonNodeOpt.isPresent()) {
            JsonNode json = jsonNodeOpt.get();
            if ("nl_filter".equals(mode)) {
                parsedFilters = parseFilters(json);
            } else if ("rca".equals(mode)) {
                affectedSpanId = json.hasNonNull("affected_span_id") ? json.get("affected_span_id").asText() : null;
                suggestedFix = json.hasNonNull("suggested_fix") ? json.get("suggested_fix").asText() : null;
            } else if ("generate_tests".equals(mode) && json.has("test_cases") && json.get("test_cases").isArray()) {
                testCases = new ArrayList<>();
                for (JsonNode item : json.get("test_cases")) {
                    @SuppressWarnings("unchecked")
                    Map<String, Object> converted = objectMapper.convertValue(item, Map.class);
                    testCases.add(converted);
                }
            }
        }

        return CopilotResponse.builder()
                .answer(rawAnswer)
                .mode(mode)
                .model(actualModel)
                .provider(provider)
                .filters(CollectionUtils.isEmpty(parsedFilters) ? null : parsedFilters)
                .affectedSpanId(affectedSpanId)
                .suggestedFix(suggestedFix)
                .testCases(CollectionUtils.isEmpty(testCases) ? null : testCases)
                .build();
    }

    private Optional<JsonNode> extractJsonNode(String text) {
        if (StringUtils.isBlank(text)) {
            return Optional.empty();
        }
        Matcher matcher = JSON_FENCE_PATTERN.matcher(text);
        if (matcher.find()) {
            try {
                return Optional.of(objectMapper.readTree(matcher.group(1)));
            } catch (Exception ignored) {
                // fall through
            }
        }
        String trimmed = text.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            try {
                return Optional.of(objectMapper.readTree(trimmed));
            } catch (Exception ignored) {
                return Optional.empty();
            }
        }
        return Optional.empty();
    }

    private static List<StructuredFilter> parseFilters(JsonNode root) {
        JsonNode arrayNode = root.isArray() ? root : root.get("filters");
        if (arrayNode == null || !arrayNode.isArray()) {
            return List.of();
        }
        List<StructuredFilter> result = new ArrayList<>();
        int idx = 1;
        for (JsonNode item : arrayNode) {
            if (!item.isObject()) {
                continue;
            }
            String field = item.path("field").asText("").trim();
            String operator = item.path("operator").asText("=").trim();
            String type = item.path("type").asText("").trim();
            if (StringUtils.isEmpty(field)) {
                continue;
            }
            if (StringUtils.isEmpty(type)) {
                type = switch (field) {
                    case "duration" -> "duration";
                    case "error_info" -> "errors";
                    case "total_estimated_cost" -> "cost";
                    case "tags" -> "list";
                    default -> "string";
                };
            }
            result.add(StructuredFilter.builder()
                    .id("copilot_filter_" + (idx++))
                    .field(field)
                    .type(type)
                    .operator(operator)
                    .key(item.path("key").asText(""))
                    .value(item.path("value").asText(""))
                    .build());
        }
        return result;
    }

    private static String truncate(String value, int maxChars) {
        if (value == null) {
            return "";
        }
        if (value.length() <= maxChars) {
            return value;
        }
        return value.substring(0, maxChars) + "...(truncated)";
    }
}
