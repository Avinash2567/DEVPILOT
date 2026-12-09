package devPilot.backend.entity;

import java.time.Instant;
import java.util.UUID;

import org.hibernate.annotations.CreationTimestamp;

import com.fasterxml.jackson.annotation.JsonIgnore;

import jakarta.persistence.*;
import lombok.*;

/**
 * Persisted GitHub repository metadata synced for an authenticated user.
 */
@Entity
@Table(name = "repositories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Repository {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonIgnore
    private User user;

    @Column(name = "github_repo_id", nullable = false)
    private Long githubRepoId;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(name = "full_name", nullable = false, length = 300)
    private String fullName;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "html_url", length = 500)
    private String htmlUrl;

    @Column(name = "default_branch", length = 100)
    private String defaultBranch;

    @Column(length = 100)
    private String language;

    @Column(name = "is_private", nullable = false)
    private boolean isPrivate;

    @Column(name = "stargazers_count")
    private Integer stargazersCount;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "index_status", nullable = false, length = 30)
    private IndexStatus indexStatus = IndexStatus.NOT_INDEXED;

    @Column(name = "last_synced_at")
    private Instant lastSyncedAt;

    @Column(name = "last_indexed_at")
    private Instant lastIndexedAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
