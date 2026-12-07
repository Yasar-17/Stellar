package com.comet.opik.api.resources.v1.priv;

import com.codahale.metrics.annotation.Timed;
import com.comet.opik.api.GuardrailSandboxRequest;
import com.comet.opik.api.GuardrailSandboxResponse;
import com.comet.opik.api.WorkspaceSafetyPolicy;
import com.comet.opik.domain.guardrails.LocalGuardrailsEngine;
import com.comet.opik.infrastructure.auth.RequestContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.parameters.RequestBody;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.inject.Inject;
import jakarta.inject.Provider;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;

@Path("/v1/private/guardrails/safety")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Timed
@RequiredArgsConstructor(onConstructor_ = @Inject)
@Tag(name = "Guardrails Safety", description = "Active guardrail policy configuration, analytics, and live test sandbox")
public class GuardrailSafetyResource {

    private final @NonNull Provider<RequestContext> requestContextProvider;
    private final @NonNull LocalGuardrailsEngine guardrailsEngine;

    @GET
    @Operation(operationId = "getWorkspaceSafetyPolicy", summary = "Get active guardrail safety policy and metrics", responses = {
            @ApiResponse(responseCode = "200", description = "Safety policy", content = @Content(schema = @Schema(implementation = WorkspaceSafetyPolicy.class)))})
    public Response getSafetyPolicy() {
        String workspaceId = requestContextProvider.get().getWorkspaceId();
        return Response.ok(guardrailsEngine.getPolicy(workspaceId)).build();
    }

    @PUT
    @Operation(operationId = "updateWorkspaceSafetyPolicy", summary = "Update active guardrail safety policy", responses = {
            @ApiResponse(responseCode = "200", description = "Updated safety policy", content = @Content(schema = @Schema(implementation = WorkspaceSafetyPolicy.class)))})
    public Response updateSafetyPolicy(
            @RequestBody(content = @Content(schema = @Schema(implementation = WorkspaceSafetyPolicy.class))) @NotNull @Valid WorkspaceSafetyPolicy policy) {
        String workspaceId = requestContextProvider.get().getWorkspaceId();
        return Response.ok(guardrailsEngine.savePolicy(workspaceId, policy)).build();
    }

    @POST
    @Path("/sandbox")
    @Operation(operationId = "testGuardrailSandbox", summary = "Run live test validation in Guardrails Sandbox", responses = {
            @ApiResponse(responseCode = "200", description = "Sandbox evaluation result", content = @Content(schema = @Schema(implementation = GuardrailSandboxResponse.class)))})
    public Response testSandbox(
            @RequestBody(content = @Content(schema = @Schema(implementation = GuardrailSandboxRequest.class))) @NotNull @Valid GuardrailSandboxRequest request) {
        return Response.ok(guardrailsEngine.evaluateSandbox(request)).build();
    }
}

