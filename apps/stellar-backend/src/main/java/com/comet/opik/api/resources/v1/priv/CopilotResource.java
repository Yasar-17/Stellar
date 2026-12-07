package com.comet.opik.api.resources.v1.priv;

import com.codahale.metrics.annotation.Timed;
import com.comet.opik.api.CopilotRequest;
import com.comet.opik.api.CopilotResponse;
import com.comet.opik.api.CopilotStatusResponse;
import com.comet.opik.domain.CopilotService;
import com.comet.opik.infrastructure.auth.RequestContext;
import com.comet.opik.infrastructure.ratelimit.RateLimited;
import io.dropwizard.jersey.errors.ErrorMessage;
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
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.glassfish.jersey.server.ChunkedOutput;

import static com.comet.opik.infrastructure.http.CorsFactory.OPIK_ACTUAL_MODEL_HEADER;
import static com.comet.opik.infrastructure.http.CorsFactory.OPIK_PROVIDER_HEADER;

@Path("/v1/private/copilot")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Timed
@Slf4j
@RequiredArgsConstructor(onConstructor_ = @Inject)
@Tag(name = "Copilot", description = "Self-hosted AI observability copilot resources")
public class CopilotResource {

    private final @NonNull Provider<RequestContext> requestContextProvider;
    private final @NonNull CopilotService copilotService;

    @GET
    @Path("/status")
    @Operation(operationId = "getCopilotStatus", summary = "Get Copilot status and available models", responses = {
            @ApiResponse(responseCode = "200", description = "Copilot status", content = @Content(schema = @Schema(implementation = CopilotStatusResponse.class))),
    })
    public Response getStatus() {
        String workspaceId = requestContextProvider.get().getWorkspaceId();
        return Response.ok(copilotService.getStatus(workspaceId)).build();
    }

    @POST
    @Path("/chat")
    @RateLimited
    @Produces({MediaType.SERVER_SENT_EVENTS, MediaType.APPLICATION_JSON})
    @Operation(operationId = "chatCopilot", summary = "Chat with self-hosted Ollie copilot", responses = {
            @ApiResponse(responseCode = "200", description = "Copilot response", content = @Content(schema = @Schema(implementation = CopilotResponse.class))),
            @ApiResponse(responseCode = "400", description = "Bad Request", content = @Content(schema = @Schema(implementation = ErrorMessage.class))),
    })
    public Response chat(
            @RequestBody(content = @Content(schema = @Schema(implementation = CopilotRequest.class))) @NotNull @Valid CopilotRequest request) {
        String workspaceId = requestContextProvider.get().getWorkspaceId();

        if (Boolean.TRUE.equals(request.stream())) {
            log.info("Streaming copilot chat for workspace '{}', mode '{}'", workspaceId, request.mode());
            var chunkedOutput = new ChunkedOutput<String>(String.class, "\n\n");
            var resolvedModel = copilotService.streamChat(request, workspaceId, chunkedOutput);
            return Response.ok()
                    .type(MediaType.SERVER_SENT_EVENTS)
                    .entity(chunkedOutput)
                    .header(OPIK_ACTUAL_MODEL_HEADER, resolvedModel.actualModel())
                    .header(OPIK_PROVIDER_HEADER, resolvedModel.provider())
                    .build();
        }

        log.info("Running copilot chat for workspace '{}', mode '{}'", workspaceId, request.mode());
        CopilotResponse response = copilotService.chat(request, workspaceId);
        return Response.ok()
                .type(MediaType.APPLICATION_JSON)
                .entity(response)
                .header(OPIK_ACTUAL_MODEL_HEADER, response.model())
                .header(OPIK_PROVIDER_HEADER, response.provider())
                .build();
    }

    @POST
    @Path("/explain-trace")
    @RateLimited
    @Operation(operationId = "explainTraceCopilot", summary = "Run root-cause analysis on a trace or span", responses = {
            @ApiResponse(responseCode = "200", description = "RCA response", content = @Content(schema = @Schema(implementation = CopilotResponse.class))),
            @ApiResponse(responseCode = "400", description = "Bad Request", content = @Content(schema = @Schema(implementation = ErrorMessage.class))),
    })
    public Response explainTrace(
            @RequestBody(content = @Content(schema = @Schema(implementation = CopilotRequest.class))) @NotNull @Valid CopilotRequest request) {
        String workspaceId = requestContextProvider.get().getWorkspaceId();
        CopilotRequest rcaRequest = request.toBuilder().mode("rca").stream(false).build();
        CopilotResponse response = copilotService.chat(rcaRequest, workspaceId);
        return Response.ok(response).build();
    }
}
