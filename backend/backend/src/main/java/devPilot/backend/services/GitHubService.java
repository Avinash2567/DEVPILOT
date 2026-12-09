package devPilot.backend.services;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * Client for fetching repository metadata, file trees, and source contents from the GitHub REST API.
 */
@Service
public class GitHubService {

    private static final String GITHUB_API_BASE = "https://api.github.com";
    private static final String GITHUB_REPOS_URL =
            "https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member";
    private static final String GITHUB_API_VERSION = "2022-11-28";
    private static final long MAX_FILE_SIZE_BYTES = 100L * 1024L;

    private static final Set<String> IGNORED_DIRECTORIES = Set.of(
            "node_modules", ".git", "target", "dist", "build", ".next", "vendor"
    );

    private static final Set<String> LOCKFILE_NAMES = Set.of(
            "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "bun.lock",
            "cargo.lock", "poetry.lock", "composer.lock", "gemfile.lock", "pipfile.lock", "flake.lock"
    );

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            ".java", ".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".sql",
            ".md", ".yml", ".yaml", ".json", ".xml", ".html", ".css"
    );

    private final RestClient restClient = RestClient.create();

    /**
     * Fetches repositories accessible to the authenticated GitHub user.
     */
    public List<GitHubRepoDto> fetchUserRepositories(String rawToken) {
        validateToken(rawToken);

        List<GitHubRepoDto> repos = restClient.get()
                .uri(GITHUB_REPOS_URL)
                .header("Authorization", "Bearer " + rawToken)
                .header("Accept", "application/vnd.github+json")
                .header("X-GitHub-Api-Version", GITHUB_API_VERSION)
                .retrieve()
                .body(new ParameterizedTypeReference<List<GitHubRepoDto>>() {});

        return repos != null ? repos : List.of();
    }

    /**
     * Fetches the recursive file tree for a repository and filters to indexable source, config, and doc files.
     */
    public List<GitHubTreeItem> fetchRepositoryTree(String rawToken, String fullName, String defaultBranch) {
        validateToken(rawToken);
        String[] ownerRepo = splitFullName(fullName);
        String branch = (defaultBranch != null && !defaultBranch.isBlank()) ? defaultBranch : "main";

        URI uri = UriComponentsBuilder.fromUriString(GITHUB_API_BASE)
                .pathSegment("repos", ownerRepo[0], ownerRepo[1], "git", "trees", branch)
                .queryParam("recursive", 1)
                .build()
                .encode()
                .toUri();

        try {
            GitHubTreeResponse response = restClient.get()
                    .uri(uri)
                    .header("Authorization", "Bearer " + rawToken)
                    .header("Accept", "application/vnd.github+json")
                    .header("X-GitHub-Api-Version", GITHUB_API_VERSION)
                    .retrieve()
                    .body(GitHubTreeResponse.class);

            if (response == null || response.tree() == null) {
                return List.of();
            }

            return response.tree().stream()
                    .filter(this::isIndexableFile)
                    .toList();
        } catch (HttpClientErrorException.Conflict ex) {
            // GitHub returns 409 Conflict when a repository is completely empty.
            return List.of();
        }
    }

    /**
     * Fetches raw UTF-8 text content of a single file in a repository.
     */
    public String fetchFileContent(String rawToken, String fullName, String defaultBranch, String filePath) {
        validateToken(rawToken);
        String[] ownerRepo = splitFullName(fullName);
        String branch = (defaultBranch != null && !defaultBranch.isBlank()) ? defaultBranch : "main";

        URI uri = UriComponentsBuilder.fromUriString(GITHUB_API_BASE)
                .pathSegment("repos", ownerRepo[0], ownerRepo[1], "contents")
                .pathSegment(filePath.split("/"))
                .queryParam("ref", branch)
                .build()
                .encode()
                .toUri();

        String content = restClient.get()
                .uri(uri)
                .header("Authorization", "Bearer " + rawToken)
                .header("Accept", "application/vnd.github.raw+json")
                .header("X-GitHub-Api-Version", GITHUB_API_VERSION)
                .retrieve()
                .body(String.class);

        return content != null ? content : "";
    }

    /**
     * Returns true if the tree entry is a blob within size limits and matches allowed source/config/doc files.
     */
    public boolean isIndexableFile(GitHubTreeItem item) {
        if (item == null || !"blob".equalsIgnoreCase(item.type()) || item.path() == null || item.path().isBlank()) {
            return false;
        }
        if (item.size() == null || item.size() <= 0 || item.size() > MAX_FILE_SIZE_BYTES) {
            return false;
        }

        String normalizedPath = item.path().replace('\\', '/');
        String[] segments = normalizedPath.split("/");
        for (int i = 0; i < segments.length - 1; i++) {
            if (IGNORED_DIRECTORIES.contains(segments[i].toLowerCase(Locale.ROOT))) {
                return false;
            }
        }

        String fileName = segments[segments.length - 1].toLowerCase(Locale.ROOT);
        if (LOCKFILE_NAMES.contains(fileName) || fileName.endsWith(".lock")) {
            return false;
        }
        if (fileName.endsWith(".min.js") || fileName.endsWith(".min.css")) {
            return false;
        }

        return ALLOWED_EXTENSIONS.stream().anyMatch(fileName::endsWith);
    }

    private void validateToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new IllegalStateException("GitHub access token must not be null or blank");
        }
    }

    private String[] splitFullName(String fullName) {
        if (fullName == null || !fullName.contains("/")) {
            throw new IllegalStateException("Invalid GitHub repository full name: " + fullName);
        }
        String[] parts = fullName.split("/", 2);
        if (parts[0].isBlank() || parts[1].isBlank()) {
            throw new IllegalStateException("Invalid GitHub repository full name: " + fullName);
        }
        return parts;
    }

    /**
     * Subset of GitHub REST API repository fields mapped from JSON.
     */
    public record GitHubRepoDto(
            Long id,
            String name,
            @JsonProperty("full_name") String fullName,
            String description,
            @JsonProperty("html_url") String htmlUrl,
            @JsonProperty("default_branch") String defaultBranch,
            String language,
            @JsonProperty("private") boolean isPrivate,
            @JsonProperty("stargazers_count") Integer stargazersCount
    ) {
    }

    /**
     * GitHub Git Tree API response payload.
     */
    public record GitHubTreeResponse(
            String sha,
            List<GitHubTreeItem> tree,
            boolean truncated
    ) {
    }

    /**
     * Single entry inside a GitHub recursive Git tree response.
     */
    public record GitHubTreeItem(
            String path,
            String mode,
            String type,
            String sha,
            Long size
    ) {
    }
}
