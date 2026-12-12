package devPilot.backend.services;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import devPilot.backend.dto.CitationDto;
import devPilot.backend.entity.ChatMessage;
import devPilot.backend.entity.ChatSession;
import devPilot.backend.entity.CodeChunk;
import devPilot.backend.entity.IndexStatus;
import devPilot.backend.entity.Repository;
import devPilot.backend.entity.User;
import devPilot.backend.repository.ChatMessageRepository;
import devPilot.backend.repository.ChatSessionRepository;
import devPilot.backend.repository.RepositoryJpaRepository;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Manages RAG chat sessions, prompt assembly from retrieved pgvector code chunks,
 * and SSE token streaming against the configured Gemini OpenAI-compatible chat completions endpoint.
 */
@Service
@Slf4j
public class ChatService {

    private static final int TOP_K_CHUNKS = 6;
    private static final int MAX_HISTORY_MESSAGES = 6;
    private static final int MAX_TITLE_LENGTH = 60;

    private static final String SYSTEM_PROMPT = """
            You are DevPilot, an expert AI code assistant helping developers understand a specific GitHub repository.
            Answer the user's question STRICTLY based on the retrieved codebase context provided below and the recent conversation history.
            Rules:
            1. Cite exact file paths and line numbers using the format `filePath:startLine-endLine` whenever referencing code, symbols, configuration, or behavior.
            2. Do NOT invent files, symbols, APIs, or implementation details that are not present in the retrieved context.
            3. If the answer cannot be determined from the retrieved codebase context, state clearly that it was not found in the indexed repository context.
            4. Keep explanations clear, concise, and technically accurate.
            """;

    private final ChatSessionRepository chatSessionRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final RepositoryJpaRepository repositoryJpaRepository;
    private final IndexingService indexingService;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String completionsPath;
    private final String apiKey;
    private final String chatModel;

    public ChatService(
            ChatSessionRepository chatSessionRepository,
            ChatMessageRepository chatMessageRepository,
            RepositoryJpaRepository repositoryJpaRepository,
            IndexingService indexingService,
            ObjectMapper objectMapper,
            @Value("${spring.ai.openai.base-url:https://generativelanguage.googleapis.com/v1beta/openai}") String baseUrl,
            @Value("${spring.ai.openai.chat.completions-path:/chat/completions}") String completionsPath,
            @Value("${spring.ai.openai.api-key}") String apiKey,
            @Value("${spring.ai.openai.chat.options.model:gemini-3.5-flash-lite}") String chatModel) {
        this.chatSessionRepository = chatSessionRepository;
        this.chatMessageRepository = chatMessageRepository;
        this.repositoryJpaRepository = repositoryJpaRepository;
        this.indexingService = indexingService;
        this.objectMapper = objectMapper;
        String normalizedBase = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.restClient = RestClient.builder().baseUrl(normalizedBase).build();
        this.completionsPath = completionsPath.startsWith("/") ? completionsPath : "/" + completionsPath;
        this.apiKey = apiKey;
        this.chatModel = chatModel;
    }

    /**
     * Creates a new chat session scoped to the authenticated user and repository.
     */
    public ChatSession createSession(UUID repoId, User user) {
        requireUser(user);
        Repository repo = repositoryJpaRepository.findByIdAndUser(repoId, user)
                .orElseThrow(() -> new IllegalStateException("Repository not found or access denied"));

        ChatSession session = ChatSession.builder()
                .user(user)
                .repository(repo)
                .title("New Chat")
                .build();
        return chatSessionRepository.save(session);
    }

    /**
     * Returns all chat sessions for a repository owned by the user, ordered by most recently updated.
     */
    public List<ChatSession> getSessionsForRepo(UUID repoId, User user) {
        requireUser(user);
        Repository repo = repositoryJpaRepository.findByIdAndUser(repoId, user)
                .orElseThrow(() -> new IllegalStateException("Repository not found or access denied"));
        return chatSessionRepository.findByUserAndRepositoryOrderByUpdatedAtDesc(user, repo);
    }

    /**
     * Returns all messages in a user-owned chat session in chronological order.
     */
    public List<ChatMessage> getSessionMessages(UUID sessionId, User user) {
        requireUser(user);
        ChatSession session = chatSessionRepository.findByIdAndUser(sessionId, user)
                .orElseThrow(() -> new IllegalStateException("Chat session not found or access denied"));
        return chatMessageRepository.findBySessionOrderByCreatedAtAsc(session);
    }

    /**
     * Deletes a user-owned chat session and all of its persisted messages.
     */
    @Transactional
    public void deleteSession(UUID sessionId, User user) {
        requireUser(user);
        ChatSession session = chatSessionRepository.findByIdAndUser(sessionId, user)
                .orElseThrow(() -> new IllegalStateException("Chat session not found or access denied"));
        chatMessageRepository.deleteBySession(session);
        chatSessionRepository.delete(session);
    }

    /**
     * Persists the user prompt, retrieves similar code chunks, and streams the grounded LLM response via SSE.
     */
    public SseEmitter streamChat(UUID sessionId, String userMessage, User user) {
        requireUser(user);
        if (userMessage == null || userMessage.isBlank()) {
            throw new IllegalStateException("Message cannot be empty");
        }
        String trimmedMessage = userMessage.trim();

        ChatSession session = chatSessionRepository.findByIdAndUser(sessionId, user)
                .orElseThrow(() -> new IllegalStateException("Chat session not found or access denied"));

        Repository repo = session.getRepository();
        if (repo.getIndexStatus() != IndexStatus.INDEXED) {
            throw new IllegalStateException("Repository must be indexed before chatting");
        }

        List<ChatMessage> existingMessages = chatMessageRepository.findBySessionOrderByCreatedAtAsc(session);
        List<ChatMessage> recentHistory = existingMessages.size() > MAX_HISTORY_MESSAGES
                ? existingMessages.subList(existingMessages.size() - MAX_HISTORY_MESSAGES, existingMessages.size())
                : existingMessages;

        chatMessageRepository.save(ChatMessage.builder()
                .session(session)
                .role("USER")
                .content(trimmedMessage)
                .build());

        if ("New Chat".equals(session.getTitle())) {
            session.setTitle(buildSessionTitle(trimmedMessage));
        }
        session.setUpdatedAt(Instant.now());
        chatSessionRepository.save(session);

        UUID repoId = repo.getId();
        String repoFullName = repo.getFullName();

        SseEmitter emitter = new SseEmitter(0L);
        AtomicBoolean disconnected = new AtomicBoolean(false);
        emitter.onCompletion(() -> disconnected.set(true));
        emitter.onTimeout(() -> disconnected.set(true));
        emitter.onError(ex -> disconnected.set(true));

        CompletableFuture.runAsync(() -> executeStreamingRag(
                emitter, disconnected, sessionId, repoId, repoFullName, trimmedMessage, recentHistory));

        return emitter;
    }

    private void executeStreamingRag(
            SseEmitter emitter,
            AtomicBoolean disconnected,
            UUID sessionId,
            UUID repoId,
            String repoFullName,
            String userMessage,
            List<ChatMessage> recentHistory) {
        try {
            List<CodeChunk> chunks = indexingService.retrieveSimilarChunks(repoId, userMessage, TOP_K_CHUNKS);
            List<CitationDto> citations = chunks.stream()
                    .map(chunk -> new CitationDto(
                            chunk.getFilePath(),
                            chunk.getStartLine(),
                            chunk.getEndLine(),
                            chunk.getContent()))
                    .toList();

            String citationsJson = objectMapper.writeValueAsString(citations);

            if (!disconnected.get()) {
                emitter.send(SseEmitter.event()
                        .name("citations")
                        .data(citations));
            }

            String userPrompt = buildUserPrompt(repoFullName, chunks, recentHistory, userMessage);
            StringBuilder fullResponse = new StringBuilder();

            streamGeminiChatCompletions(userPrompt, emitter, disconnected, sessionId, fullResponse);

            ChatSession managedSession = chatSessionRepository.findById(sessionId)
                    .orElseThrow(() -> new IllegalStateException("Chat session not found: " + sessionId));

            chatMessageRepository.save(ChatMessage.builder()
                    .session(managedSession)
                    .role("ASSISTANT")
                    .content(fullResponse.toString())
                    .citationsJson(citationsJson)
                    .build());

            managedSession.setUpdatedAt(Instant.now());
            chatSessionRepository.save(managedSession);

            if (!disconnected.get()) {
                emitter.send(SseEmitter.event()
                        .name("done")
                        .data(Map.of("done", true)));
                emitter.complete();
            }
        } catch (Exception ex) {
            log.error("Error streaming RAG chat response for session {}: {}", sessionId, ex.getMessage(), ex);
            if (!disconnected.get()) {
                String errorMessage = (ex.getMessage() != null && !ex.getMessage().isBlank())
                        ? ex.getMessage()
                        : "Failed to stream assistant response";
                try {
                    emitter.send(SseEmitter.event()
                            .name("error")
                            .data(Map.of("message", errorMessage)));
                    emitter.complete();
                } catch (IOException | IllegalStateException sendEx) {
                    disconnected.set(true);
                    emitter.completeWithError(ex);
                }
            }
        }
    }

    private void streamGeminiChatCompletions(
            String userPrompt,
            SseEmitter emitter,
            AtomicBoolean disconnected,
            UUID sessionId,
            StringBuilder fullResponse) {
        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("model", chatModel);
        requestBody.put("stream", true);
        requestBody.put("messages", List.of(
                Map.of("role", "system", "content", SYSTEM_PROMPT),
                Map.of("role", "user", "content", userPrompt)));

        restClient.post()
                .uri(completionsPath)
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.TEXT_EVENT_STREAM)
                .header("Authorization", "Bearer " + apiKey)
                .body(requestBody)
                .exchange((request, response) -> {
                    if (response.getStatusCode().isError()) {
                        String errBody = new String(response.getBody().readAllBytes(), StandardCharsets.UTF_8);
                        throw new IllegalStateException(
                                "Chat completion request failed (" + response.getStatusCode().value() + "): " + errBody);
                    }

                    try (BufferedReader reader = new BufferedReader(
                            new InputStreamReader(response.getBody(), StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = reader.readLine()) != null) {
                            if (disconnected.get()) {
                                break;
                            }
                            if (!line.startsWith("data:")) {
                                continue;
                            }
                            String data = line.substring(5).trim();
                            if (data.isEmpty()) {
                                continue;
                            }
                            if ("[DONE]".equals(data)) {
                                break;
                            }

                            JsonNode root = objectMapper.readTree(data);
                            JsonNode contentNode = root.path("choices").path(0).path("delta").path("content");
                            if (!contentNode.isString()) {
                                continue;
                            }
                            String chunk = contentNode.asString("");
                            if (chunk.isEmpty()) {
                                continue;
                            }

                            fullResponse.append(chunk);
                            if (!disconnected.get()) {
                                try {
                                    emitter.send(SseEmitter.event()
                                            .name("token")
                                            .data(Map.of("text", chunk)));
                                } catch (IOException | IllegalStateException sendEx) {
                                    disconnected.set(true);
                                    log.debug("SSE client disconnected during streaming for session {}: {}",
                                            sessionId, sendEx.getMessage());
                                    break;
                                }
                            }
                        }
                    }
                    return null;
                });
    }

    private String buildUserPrompt(
            String repoFullName,
            List<CodeChunk> chunks,
            List<ChatMessage> recentHistory,
            String userMessage) {
        StringBuilder sb = new StringBuilder();
        sb.append("Repository: ").append(repoFullName).append("\n\n");
        sb.append("## Retrieved Codebase Context\n");

        if (chunks.isEmpty()) {
            sb.append("No matching code chunks were retrieved from the index.\n\n");
        } else {
            for (CodeChunk chunk : chunks) {
                sb.append("File: ").append(chunk.getFilePath())
                        .append(" (Lines ").append(chunk.getStartLine())
                        .append("-").append(chunk.getEndLine()).append(")\n")
                        .append("```\n")
                        .append(chunk.getContent())
                        .append("\n```\n\n");
            }
        }

        if (!recentHistory.isEmpty()) {
            sb.append("## Recent Conversation History\n");
            for (ChatMessage msg : recentHistory) {
                sb.append(msg.getRole()).append(": ").append(msg.getContent()).append("\n\n");
            }
        }

        sb.append("## User Question\n").append(userMessage);
        return sb.toString();
    }

    private String buildSessionTitle(String message) {
        String normalized = message.replaceAll("\\s+", " ").trim();
        if (normalized.length() <= MAX_TITLE_LENGTH) {
            return normalized;
        }
        return normalized.substring(0, MAX_TITLE_LENGTH - 3).trim() + "...";
    }

    private void requireUser(User user) {
        if (user == null) {
            throw new IllegalStateException("Authenticated user is required");
        }
    }
}
