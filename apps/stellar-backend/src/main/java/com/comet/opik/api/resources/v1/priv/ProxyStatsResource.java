package com.comet.opik.api.resources.v1.priv;

import com.codahale.metrics.annotation.Timed;
import com.comet.opik.api.ProxyGatewayStats;
import com.comet.opik.domain.proxy.LlmProxyService;
import com.comet.opik.infrastructure.auth.RequestContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.inject.Inject;
import jakarta.inject.Provider;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;

@Path("/v1/private/proxy")
@Produces(MediaType.APPLICATION_JSON)
@Timed
@RequiredArgsConstructor(onConstructor_ = @Inject)
@Tag(name = "Proxy Gateway Metrics", description = "LLM Proxy Gateway cache hit rate and savings telemetry")
public class ProxyStatsResource {

    private final @NonNull Provider<RequestContext> requestContextProvider;
    private final @NonNull LlmProxyService llmProxyService;

    @GET
    @Path("/stats")
    @Operation(operationId = "getProxyGatewayStats", summary = "Get LLM Proxy Gateway cache metrics", responses = {
            @ApiResponse(responseCode = "200", description = "Gateway stats", content = @Content(schema = @Schema(implementation = ProxyGatewayStats.class)))})
    public Response getStats() {
        String workspaceId = requestContextProvider.get().getWorkspaceId();
        return Response.ok(llmProxyService.getStats(workspaceId)).build();
    }
}
