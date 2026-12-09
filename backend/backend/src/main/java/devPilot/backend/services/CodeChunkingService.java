package devPilot.backend.services;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import org.springframework.stereotype.Service;

/**
 * Splits source files into overlapping line-aware chunks while preserving line numbers.
 */
@Service
public class CodeChunkingService {

    private static final int CHUNK_SIZE_LINES = 100;
    private static final int OVERLAP_LINES = 15;
    private static final int STEP_LINES = CHUNK_SIZE_LINES - OVERLAP_LINES;

    /**
     * Splits a file's text into ~100-line chunks with a 15-line overlap.
     */
    public List<CodeChunkData> chunkFile(String filePath, String content) {
        if (filePath == null || filePath.isBlank() || content == null || content.isBlank()) {
            return List.of();
        }

        String[] lines = content.split("\\R");
        if (lines.length == 0) {
            return List.of();
        }

        List<CodeChunkData> chunks = new ArrayList<>();
        int chunkIndex = 0;
        int startIdx = 0;

        while (startIdx < lines.length) {
            int endIdx = Math.min(startIdx + CHUNK_SIZE_LINES, lines.length);
            String chunkContent = String.join("\n", Arrays.copyOfRange(lines, startIdx, endIdx));

            if (!chunkContent.isBlank()) {
                chunks.add(new CodeChunkData(
                        filePath,
                        chunkIndex++,
                        startIdx + 1,
                        endIdx,
                        chunkContent
                ));
            }

            if (endIdx >= lines.length) {
                break;
            }
            startIdx += STEP_LINES;
        }

        return chunks;
    }

    /**
     * Intermediate representation of a line-bounded code chunk prior to embedding.
     */
    public record CodeChunkData(
            String filePath,
            int chunkIndex,
            int startLine,
            int endLine,
            String content
    ) {
    }
}
