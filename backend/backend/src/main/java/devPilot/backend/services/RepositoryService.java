package devPilot.backend.services;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import devPilot.backend.entity.IndexStatus;
import devPilot.backend.entity.Repository;
import devPilot.backend.entity.User;
import devPilot.backend.repository.RepositoryJpaRepository;
import devPilot.backend.services.GitHubService.GitHubRepoDto;
import lombok.RequiredArgsConstructor;

/**
 * Syncs and retrieves GitHub repositories for authenticated users.
 */
@Service
@RequiredArgsConstructor
public class RepositoryService {

    private final RepositoryJpaRepository repositoryJpaRepository;
    private final GitHubService gitHubService;
    private final UserService userService;

    /**
     * Fetches the user's GitHub repositories and upserts them into PostgreSQL,
     * preserving existing indexing state for previously synced repositories.
     */
    @Transactional
    public List<Repository> syncUserRepositories(User user) {
        String rawToken = userService.getDecryptedAccessToken(user);
        List<GitHubRepoDto> remoteRepos = gitHubService.fetchUserRepositories(rawToken);
        Instant syncedAt = Instant.now();

        List<Repository> toSave = remoteRepos.stream()
                .map(dto -> upsertRepository(user, dto, syncedAt))
                .toList();

        repositoryJpaRepository.saveAll(toSave);
        return repositoryJpaRepository.findByUserOrderByLastSyncedAtDesc(user);
    }

    @Transactional(readOnly = true)
    public List<Repository> getUserRepositories(User user) {
        return repositoryJpaRepository.findByUserOrderByLastSyncedAtDesc(user);
    }

    @Transactional(readOnly = true)
    public Repository getUserRepositoryById(UUID repoId, User user) {
        return repositoryJpaRepository.findByIdAndUser(repoId, user)
                .orElseThrow(() -> new RuntimeException("Repository not found or unauthorized: " + repoId));
    }

    private Repository upsertRepository(User user, GitHubRepoDto dto, Instant syncedAt) {
        return repositoryJpaRepository.findByUserAndGithubRepoId(user, dto.id())
                .map(existing -> {
                    existing.setName(dto.name());
                    existing.setFullName(dto.fullName());
                    existing.setDescription(dto.description());
                    existing.setHtmlUrl(dto.htmlUrl());
                    existing.setDefaultBranch(dto.defaultBranch());
                    existing.setLanguage(dto.language());
                    existing.setPrivate(dto.isPrivate());
                    existing.setStargazersCount(dto.stargazersCount());
                    existing.setLastSyncedAt(syncedAt);
                    return existing;
                })
                .orElseGet(() -> Repository.builder()
                        .user(user)
                        .githubRepoId(dto.id())
                        .name(dto.name())
                        .fullName(dto.fullName())
                        .description(dto.description())
                        .htmlUrl(dto.htmlUrl())
                        .defaultBranch(dto.defaultBranch())
                        .language(dto.language())
                        .isPrivate(dto.isPrivate())
                        .stargazersCount(dto.stargazersCount())
                        .indexStatus(IndexStatus.NOT_INDEXED)
                        .lastSyncedAt(syncedAt)
                        .build());
    }
}
