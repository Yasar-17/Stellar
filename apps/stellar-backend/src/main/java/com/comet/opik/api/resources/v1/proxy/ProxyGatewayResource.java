package com.comet.opik.api.resources.v1.proxy;

import com.codahale.metrics.annotation.Timed;
import com.comet.opik.domain.proxy.LlmProxyService;
import com.comet.opik.domain.proxy.LlmProxyService.ProxyOptions;
import dev.langchain4j.model.openai.internal.chat.ChatCompletionRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import static com.comet.opik.infrastructure.http.CorsFactory.OPIK_ACTUAL_MODEL_HEADER;
import static com.comet.opik.infrastructure.http.CorsFactory.OPIK_PROVIDER_HEADER;

@Path("/v1/proxy")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Timed
@Slf4j
@RequiredArgsConstructor(onConstructor_ = @Inject)
@Tag(name = "LLM Proxy Gateway", description = "OpenAI-compatible LLM Proxy Gateway with automatic tracing, fallback routing, and Redis caching")
public class ProxyGatewayResource {

    public static final String HEADER_PROJECT = "X-Stellar-Project";
    public static final String HEADER_CACHE = "X-Stellar-Cache";
    public static final String HEADER_FALLBACK_MODEL = "X-Stellar-Fallback-Model";
    public static final String HEADER_CACHE_HIT = "X-Stellar-Cache-Hit";
    public static final String HEADER_CACHE_TYPE = "X-Stellar-Cache-Type";
    public static final String HEADER_FALLBACK_USED = "X-Stellar-Fallback-Used";
    public static final String HEADER_TRACE_ID = "X-Stellar-Trace-Id";
    public static final String HEADER_LATENCY_MS = "X-Stellar-Latency-Ms";

    private final @NonNull LlmProxyService llmProxyService;

    @POST
    @Path("/chat/completions")
    @Produces({MediaType.SERVER_SENT_EVENTS, MediaType.APPLICATION_JSON})
    @Operation(operationId = "proxyChatCompletions", summary = "OpenAI-compatible Chat Completions Proxy")
    public Response chatCompletions(
            @HeaderParam(HEADER_PROJECT) String projectHeader,
            @HeaderParam(HEADER_CACHE) String cacheHeader,
            @HeaderParam(HEADER_FALLBACK_MODEL) String fallbackModelHeader,
            @NotNull @Valid ChatCompletionRequest request) {

        boolean cacheEnabled = cacheHeader == null || !"false".equalsIgnoreCase(cacheHeader.trim());
        boolean semanticCache = cacheEnabled && (cacheHeader == null || !"exact".equalsIgnoreCase(cacheHeader.trim()));

        ProxyOptions options = ProxyOptions.builder()
                .projectName(projectHeader)
                .cacheEnabled(cacheEnabled)
                .semanticCache(semanticCache)
                .fallbackModel(fallbackModelHeader)
                .build();

        if (Boolean.TRUE.equals(request.stream())) {
            var streamResult = llmProxyService.executeStreamingCompletion(request, options);
            var builder = Response.ok()
                    .type(MediaType.SERVER_SENT_EVENTS)
                    .entity(streamResult.output())
                    .header(HEADER_CACHE_HIT, String.valueOf(streamResult.cacheHit()))
                    .header(HEADER_FALLBACK_USED, String.valueOf(streamResult.fallbackUsed()))
                    .header(HEADER_TRACE_ID, streamResult.traceId().toString())
                    .header(OPIK_ACTUAL_MODEL_HEADER, streamResult.usedModel())
                    .header(OPIK_PROVIDER_HEADER, streamResult.provider());
            if (streamResult.cacheType() != null) {
                builder.header(HEADER_CACHE_TYPE, streamResult.cacheType());
            }
            return builder.build();
        }

        var result = llmProxyService.executeCompletion(request, options);
        var builder = Response.ok()
                .type(MediaType.APPLICATION_JSON)
                .entity(result.response())
                .header(HEADER_CACHE_HIT, String.valueOf(result.cacheHit()))
                .header(HEADER_FALLBACK_USED, String.valueOf(result.fallbackUsed()))
                .header(HEADER_TRACE_ID, result.traceId().toString())
                .header(HEADER_LATENCY_MS, String.valueOf(result.latencyMs()))
                .header(OPIK_ACTUAL_MODEL_HEADER, result.usedModel())
                .header(OPIK_PROVIDER_HEADER, result.provider());
        if (result.cacheType() != null) {
            builder.header(HEADER_CACHE_TYPE, result.cacheType());
        }
        return builder.build();
    }
}
