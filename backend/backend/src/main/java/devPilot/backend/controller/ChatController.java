package devPilot.backend.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import devPilot.backend.dto.ApiResponse;
import devPilot.backend.dto.ChatRequest;
import devPilot.backend.entity.ChatMessage;
import devPilot.backend.entity.ChatSession;
import devPilot.backend.entity.User;
import devPilot.backend.services.ChatService;
import lombok.RequiredArgsConstructor;

/**
 * REST and SSE endpoints for RAG chat sessions, message history, and streaming responses.
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    @PostMapping("/repositories/{repoId}/sessions")
    public ResponseEntity<ApiResponse<ChatSession>> createSession(
            @PathVariable UUID repoId,
            @AuthenticationPrincipal User user) {
        ChatSession session = chatService.createSession(repoId, user);
        return ResponseEntity.ok(ApiResponse.success(session, "Chat session created"));
    }

    @GetMapping("/repositories/{repoId}/sessions")
    public ResponseEntity<ApiResponse<List<ChatSession>>> getSessionsForRepo(
            @PathVariable UUID repoId,
            @AuthenticationPrincipal User user) {
        List<ChatSession> sessions = chatService.getSessionsForRepo(repoId, user);
        return ResponseEntity.ok(ApiResponse.success(sessions, "Chat sessions fetched"));
    }

    @GetMapping("/sessions/{sessionId}/messages")
    public ResponseEntity<ApiResponse<List<ChatMessage>>> getSessionMessages(
            @PathVariable UUID sessionId,
            @AuthenticationPrincipal User user) {
        List<ChatMessage> messages = chatService.getSessionMessages(sessionId, user);
        return ResponseEntity.ok(ApiResponse.success(messages, "Chat messages fetched"));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<ApiResponse<Void>> deleteSession(
            @PathVariable UUID sessionId,
            @AuthenticationPrincipal User user) {
        chatService.deleteSession(sessionId, user);
        return ResponseEntity.ok(ApiResponse.success(null, "Chat session deleted"));
    }

    @PostMapping(value = "/sessions/{sessionId}/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter chat(
            @PathVariable UUID sessionId,
            @RequestBody ChatRequest request,
            @AuthenticationPrincipal User user) {
        String message = request != null ? request.message() : null;
        return chatService.streamChat(sessionId, message, user);
    }
}
