package devPilot.backend.services;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import devPilot.backend.entity.CodeChunk;
import devPilot.backend.entity.IndexStatus;
import devPilot.backend.entity.Repository;
import devPilot.backend.entity.User;
import devPilot.backend.repository.CodeChunkRepository;
import devPilot.backend.repository.RepositoryJpaRepository;
import devPilot.backend.services.CodeChunkingService.CodeChunkData;
import devPilot.backend.services.GitHubService.GitHubTreeItem;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Orchestrates asynchronous repository indexing into pgvector and semantic chunk retrieval.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class IndexingService {

    private static final int EMBEDDING_BATCH_SIZE = 20;
    private static final int MAX_EMBEDDING_INPUT_CHARS = 6000;
    private static final long INTER_BATCH_DELAY_MS = 1000L;

    private final RepositoryJpaRepository repositoryJpaRepository;
    private final CodeChunkRepository codeChunkRepository;
    private final GitHubService gitHubService;
    private final UserService userService;
    private final CodeChunkingService codeChunkingService;
    private final EmbeddingModel embeddingModel;
    private final ObjectProvider<IndexingService> selfProvider;

    /**
     * Marks the repository as INDEXING and launches asynchronous indexing in the background.
     */
    public Repository startIndexing(UUID repoId, User user) {
        if (user == null) {
            throw new IllegalStateException("Authenticated user is required to index a repository");
        }

        Repository repo = repositoryJpaRepository.findByIdAndUser(repoId, user)
                .orElseThrow(() -> new IllegalStateException("Repository not found or access denied"));

        String rawGithubToken = userService.getDecryptedAccessToken(user);
        repo.setIndexStatus(IndexStatus.INDEXING);
        Repository saved = repositoryJpaRepository.save(repo);

        // Invoke via Spring proxy so @Async executes on a background thread after INDEXING is committed.
        selfProvider.getObject().indexRepositoryAsync(saved.getId(), rawGithubToken);
        return saved;
    }

    /**
     * Clears previous chunks, fetches source files, generates embeddings in batches, and persists vectors.
     */
    @Async
    public void indexRepositoryAsync(UUID repoId, String rawToken) {
        Repository repo = repositoryJpaRepository.findById(repoId)
                .orElseThrow(() -> new IllegalStateException("Repository not found: " + repoId));

        try {
            codeChunkRepository.deleteByRepository(repo);

            List<GitHubTreeItem> files = gitHubService.fetchRepositoryTree(
                    rawToken, repo.getFullName(), repo.getDefaultBranch());

            List<CodeChunkData> allChunks = new ArrayList<>();
            for (GitHubTreeItem file : files) {
                try {
                    String content = gitHubService.fetchFileContent(
                            rawToken, repo.getFullName(), repo.getDefaultBranch(), file.path());
                    if (content != null && !content.isBlank()) {
                        allChunks.addAll(codeChunkingService.chunkFile(file.path(), content));
                    }
                } catch (Exception fileEx) {
                    log.warn("Skipping file {} in {}: {}", file.path(), repo.getFullName(), fileEx.getMessage());
                }
            }

            for (int i = 0; i < allChunks.size(); i += EMBEDDING_BATCH_SIZE) {
                List<CodeChunkData> batch = allChunks.subList(
                        i, Math.min(i + EMBEDDING_BATCH_SIZE, allChunks.size()));

                List<String> inputs = batch.stream()
                        .map(this::buildEmbeddingInput)
                        .toList();

                List<float[]> embeddings = embeddingModel.embed(inputs);
                for (int j = 0; j < batch.size(); j++) {
                    CodeChunkData chunk = batch.get(j);
                    String vectorLiteral = toVectorString(embeddings.get(j));
                    codeChunkRepository.insertChunkWithEmbedding(
                            UUID.randomUUID(),
                            repo.getId(),
                            chunk.filePath(),
                            chunk.chunkIndex(),
                            chunk.startLine(),
                            chunk.endLine(),
                            chunk.content(),
                            vectorLiteral);
                }

                if (i + EMBEDDING_BATCH_SIZE < allChunks.size()) {
                    pauseBetweenBatches();
                }
            }

            repo.setIndexStatus(IndexStatus.INDEXED);
            repo.setLastIndexedAt(Instant.now());
            repositoryJpaRepository.save(repo);
            log.info("Successfully indexed repository {} ({} files, {} chunks)",
                    repo.getFullName(), files.size(), allChunks.size());
        } catch (Exception ex) {
            log.error("Failed to index repository {}: {}", repo.getFullName(), ex.getMessage(), ex);
            repo.setIndexStatus(IndexStatus.FAILED);
            repositoryJpaRepository.save(repo);
        }
    }

    /**
     * Embeds the natural-language query and retrieves the top-K most similar code chunks via pgvector cosine distance.
     */
    public List<CodeChunk> retrieveSimilarChunks(UUID repoId, String query, int topK) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        int limit = topK > 0 ? topK : 5;
        float[] queryEmbedding = embeddingModel.embed(query);
        String vectorLiteral = toVectorString(queryEmbedding);
        return codeChunkRepository.findTopSimilarChunks(repoId, vectorLiteral, limit);
    }

    /**
     * Returns the number of persisted chunks for a repository.
     */
    public long getChunkCount(Repository repository) {
        return codeChunkRepository.countByRepository(repository);
    }

    private String buildEmbeddingInput(CodeChunkData chunk) {
        String text = "File: " + chunk.filePath()
                + " (lines " + chunk.startLine() + "-" + chunk.endLine() + ")\n"
                + chunk.content();
        if (text.length() > MAX_EMBEDDING_INPUT_CHARS) {
            return text.substring(0, MAX_EMBEDDING_INPUT_CHARS);
        }
        return text;
    }

    private void pauseBetweenBatches() {
        try {
            Thread.sleep(INTER_BATCH_DELAY_MS);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while pacing embedding batches", ie);
        }
    }

    private String toVectorString(float[] vector) {
        StringBuilder sb = new StringBuilder(vector.length * 10);
        sb.append('[');
        for (int i = 0; i < vector.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(vector[i]);
        }
        sb.append(']');
        return sb.toString();
    }
}
