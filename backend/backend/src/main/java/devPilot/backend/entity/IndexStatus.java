package devPilot.backend.entity;

/**
 * Tracks the RAG indexing lifecycle state of a synced GitHub repository.
 */
public enum IndexStatus {
    NOT_INDEXED,
    INDEXING,
    INDEXED,
    FAILED
}
