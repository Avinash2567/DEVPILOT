package devPilot.backend.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import devPilot.backend.entity.Repository;
import devPilot.backend.entity.User;

/**
 * Spring Data JPA repository for {@link Repository} entities.
 */
public interface RepositoryJpaRepository extends JpaRepository<Repository, UUID> {

    List<Repository> findByUserOrderByLastSyncedAtDesc(User user);

    Optional<Repository> findByUserAndGithubRepoId(User user, Long githubRepoId);

    Optional<Repository> findByIdAndUser(UUID id, User user);
}
