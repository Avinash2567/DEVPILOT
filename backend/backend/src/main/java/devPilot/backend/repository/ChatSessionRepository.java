package devPilot.backend.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import devPilot.backend.entity.ChatSession;
import devPilot.backend.entity.Repository;
import devPilot.backend.entity.User;

/**
 * Spring Data JPA repository for {@link ChatSession} entities.
 */
public interface ChatSessionRepository extends JpaRepository<ChatSession, UUID> {

    List<ChatSession> findByUserAndRepositoryOrderByUpdatedAtDesc(User user, Repository repository);

    @EntityGraph(attributePaths = { "repository", "user" })
    Optional<ChatSession> findByIdAndUser(UUID id, User user);
}
