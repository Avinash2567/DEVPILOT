package devPilot.backend.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import devPilot.backend.entity.CodeChunk;
import devPilot.backend.entity.Repository;

/**
 * Spring Data JPA repository for {@link CodeChunk} entities and pgvector similarity search.
 */
public interface CodeChunkRepository extends JpaRepository<CodeChunk, UUID> {

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Transactional
    @Query("DELETE FROM CodeChunk c WHERE c.repository = :repository")
    void deleteByRepository(@Param("repository") Repository repository);

    long countByRepository(Repository repository);

    @Modifying
    @Transactional
    @Query(value = """
            INSERT INTO code_chunks (id, repository_id, file_path, chunk_index, start_line, end_line, content, embedding)
            VALUES (:id, :repositoryId, :filePath, :chunkIndex, :startLine, :endLine, :content, CAST(:embedding AS vector))
            """, nativeQuery = true)
    void insertChunkWithEmbedding(
            @Param("id") UUID id,
            @Param("repositoryId") UUID repositoryId,
            @Param("filePath") String filePath,
            @Param("chunkIndex") Integer chunkIndex,
            @Param("startLine") Integer startLine,
            @Param("endLine") Integer endLine,
            @Param("content") String content,
            @Param("embedding") String embedding);

    @Query(value = """
            SELECT *
            FROM code_chunks
            WHERE repository_id = :repositoryId
              AND embedding IS NOT NULL
            ORDER BY embedding <=> CAST(:queryEmbedding AS vector) ASC
            LIMIT :limit
            """, nativeQuery = true)
    List<CodeChunk> findTopSimilarChunks(
            @Param("repositoryId") UUID repositoryId,
            @Param("queryEmbedding") String queryEmbedding,
            @Param("limit") int limit);
}
