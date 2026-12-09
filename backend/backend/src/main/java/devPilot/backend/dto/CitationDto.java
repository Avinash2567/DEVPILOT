package devPilot.backend.dto;

/**
 * Source code citation returned alongside RAG chat responses.
 */
public record CitationDto(String filePath, Integer startLine, Integer endLine, String snippet) {
}
