package devPilot.backend.controller;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import devPilot.backend.dto.ApiResponse;
import devPilot.backend.entity.IndexStatus;
import devPilot.backend.entity.Repository;
import devPilot.backend.entity.User;
import devPilot.backend.services.IndexingService;
import devPilot.backend.services.RepositoryService;
import lombok.RequiredArgsConstructor;

/**
 * REST endpoints for syncing, retrieving, and indexing a user's GitHub repositories.
 */
@RestController
@RequestMapping("/api/repositories")
@RequiredArgsConstructor
public class RepositoryController {

    private final RepositoryService repositoryService;
    private final IndexingService indexingService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<Repository>>> getRepositories(@AuthenticationPrincipal User user) {
        List<Repository> repositories = repositoryService.getUserRepositories(user);
        return ResponseEntity.ok(ApiResponse.success(repositories, "Repositories retrieved successfully"));
    }

    @PostMapping("/sync")
    public ResponseEntity<ApiResponse<List<Repository>>> syncRepositories(@AuthenticationPrincipal User user) {
        List<Repository> repositories = repositoryService.syncUserRepositories(user);
        return ResponseEntity.ok(ApiResponse.success(repositories, "Repositories synced successfully"));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Repository>> getRepository(
            @PathVariable UUID id,
            @AuthenticationPrincipal User user) {
        Repository repository = repositoryService.getUserRepositoryById(id, user);
        return ResponseEntity.ok(ApiResponse.success(repository, "Repository retrieved successfully"));
    }

    @PostMapping("/{id}/index")
    public ResponseEntity<ApiResponse<Repository>> indexRepository(
            @PathVariable UUID id,
            @AuthenticationPrincipal User user) {
        Repository repository = indexingService.startIndexing(id, user);
        return ResponseEntity.ok(ApiResponse.success(repository, "Repository indexing started"));
    }

    @GetMapping("/{id}/index/status")
    public ResponseEntity<ApiResponse<IndexStatusResponse>> getIndexStatus(
            @PathVariable UUID id,
            @AuthenticationPrincipal User user) {
        Repository repository = repositoryService.getUserRepositoryById(id, user);
        long chunkCount = indexingService.getChunkCount(repository);
        IndexStatusResponse status = new IndexStatusResponse(
                repository.getId(),
                repository.getIndexStatus(),
                repository.getLastIndexedAt(),
                chunkCount
        );
        return ResponseEntity.ok(ApiResponse.success(status, "Repository index status retrieved successfully"));
    }

    /**
     * Summary payload for repository indexing progress and persisted chunk count.
     */
    public record IndexStatusResponse(
            UUID repositoryId,
            IndexStatus indexStatus,
            Instant lastIndexedAt,
            long chunkCount
    ) {
    }
}
