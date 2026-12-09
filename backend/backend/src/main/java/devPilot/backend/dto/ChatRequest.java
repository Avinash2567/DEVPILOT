package devPilot.backend.dto;

/**
 * Request payload for sending a user message to a chat session.
 */
public record ChatRequest(String message) {
}
