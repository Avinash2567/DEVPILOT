package devPilot.backend.config;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.ai.chat.metadata.DefaultUsage;
import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.Embedding;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.embedding.EmbeddingOptions;
import org.springframework.ai.embedding.EmbeddingRequest;
import org.springframework.ai.embedding.EmbeddingResponse;
import org.springframework.ai.embedding.EmbeddingResponseMetadata;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import lombok.extern.slf4j.Slf4j;

/**
 * Provides a Gemini-compatible {@link EmbeddingModel} for OpenAI-compatible {@code /embeddings}
 * endpoints that omit the {@code usage} object (which causes Spring AI 2.1's {@code openai-java}
 * client to throw {@code OpenAIInvalidDataException: `usage` is not set}).
 */
@Configuration
@Slf4j
public class EmbeddingConfig {

    private static final int MAX_RETRIES = 3;
    private static final int MAX_RATE_LIMIT_RETRIES = 6;
    private static final long INITIAL_BACKOFF_MS = 1500L;
    private static final long DEFAULT_RATE_LIMIT_WAIT_MS = 32_000L;
    private static final long MAX_RATE_LIMIT_WAIT_MS = 65_000L;
    private static final Pattern RETRY_DELAY_PATTERN =
            Pattern.compile("(?i)(?:\"retryDelay\"\\s*:\\s*\"|retry in )(\\d+(?:\\.\\d+)?)s");

    @Bean
    @Primary
    public EmbeddingModel geminiCompatibleEmbeddingModel(
            @Value("${spring.ai.openai.base-url:https://generativelanguage.googleapis.com/v1beta/openai}") String baseUrl,
            @Value("${spring.ai.openai.embedding.embeddings-path:/embeddings}") String embeddingsPath,
            @Value("${spring.ai.openai.api-key}") String apiKey,
            @Value("${spring.ai.openai.embedding.options.model:gemini-embedding-001}") String defaultModel,
            @Value("${spring.ai.openai.embedding.options.dimensions:}") String defaultDimensionsRaw) {

        String normalizedBase = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        String normalizedPath = embeddingsPath.startsWith("/") ? embeddingsPath : "/" + embeddingsPath;
        Integer defaultDimensions = parseDimensions(defaultDimensionsRaw);
        RestClient restClient = RestClient.builder().baseUrl(normalizedBase).build();

        return new EmbeddingModel() {
            @Override
            public EmbeddingResponse call(EmbeddingRequest request) {
                List<String> inputs = request.getInstructions();
                if (inputs == null || inputs.isEmpty()) {
                    return new EmbeddingResponse(List.of());
                }

                EmbeddingOptions options = request.getOptions();
                String model = (options != null && options.getModel() != null && !options.getModel().isBlank())
                        ? options.getModel()
                        : defaultModel;
                Integer dimensions = (options != null && options.getDimensions() != null)
                        ? options.getDimensions()
                        : defaultDimensions;

                Map<String, Object> body = new LinkedHashMap<>();
                body.put("model", model);
                body.put("input", inputs);
                if (dimensions != null && dimensions > 0) {
                    body.put("dimensions", dimensions);
                }

                EmbeddingApiResponse response = executeWithRetry(restClient, normalizedPath, apiKey, body);
                if (response == null || response.data() == null || response.data().isEmpty()) {
                    throw new IllegalStateException("Embedding endpoint returned an empty data array");
                }

                List<EmbeddingApiItem> sorted = new ArrayList<>(response.data());
                sorted.sort(Comparator.comparingInt(item -> item.index() != null ? item.index() : 0));

                List<Embedding> embeddings = new ArrayList<>(sorted.size());
                for (int i = 0; i < sorted.size(); i++) {
                    EmbeddingApiItem item = sorted.get(i);
                    int idx = item.index() != null ? item.index() : i;
                    embeddings.add(new Embedding(toFloatArray(item.embedding()), idx));
                }

                EmbeddingResponseMetadata metadata = new EmbeddingResponseMetadata();
                metadata.setModel(response.model() != null ? response.model() : model);
                if (response.usage() != null) {
                    Integer promptTokens = response.usage().prompt_tokens() != null ? response.usage().prompt_tokens() : 0;
                    Integer totalTokens = response.usage().total_tokens() != null ? response.usage().total_tokens() : promptTokens;
                    metadata.setUsage(new DefaultUsage(promptTokens, 0, totalTokens));
                }
                return new EmbeddingResponse(embeddings, metadata);
            }

            @Override
            public float[] embed(Document document) {
                return embed(getEmbeddingContent(document));
            }
        };
    }

    private static EmbeddingApiResponse executeWithRetry(
            RestClient restClient,
            String path,
            String apiKey,
            Map<String, Object> body) {
        long backoffMs = INITIAL_BACKOFF_MS;
        int transientAttempt = 0;
        int rateLimitAttempt = 0;

        while (true) {
            try {
                return restClient.post()
                        .uri(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Authorization", "Bearer " + apiKey)
                        .body(body)
                        .retrieve()
                        .body(EmbeddingApiResponse.class);
            } catch (HttpClientErrorException.TooManyRequests ex) {
                rateLimitAttempt++;
                if (rateLimitAttempt > MAX_RATE_LIMIT_RETRIES) {
                    throw ex;
                }
                long waitMs = resolveRateLimitWaitMs(ex);
                log.warn("Embedding rate limit hit (attempt {}/{}). Waiting {} ms before retry",
                        rateLimitAttempt, MAX_RATE_LIMIT_RETRIES, waitMs);
                sleepQuietly(waitMs);
            } catch (HttpServerErrorException | ResourceAccessException ex) {
                transientAttempt++;
                if (transientAttempt > MAX_RETRIES) {
                    throw ex;
                }
                log.warn("Embedding request failed (attempt {}/{}): {}. Retrying in {} ms",
                        transientAttempt, MAX_RETRIES, ex.getMessage(), backoffMs);
                sleepQuietly(backoffMs);
                backoffMs *= 2;
            }
        }
    }

    private static long resolveRateLimitWaitMs(HttpClientErrorException.TooManyRequests ex) {
        String responseBody = ex.getResponseBodyAsString();
        if (responseBody != null && !responseBody.isBlank()) {
            Matcher matcher = RETRY_DELAY_PATTERN.matcher(responseBody);
            if (matcher.find()) {
                String secondsGroup = matcher.group(1);
                if (secondsGroup != null) {
                    long parsedMs = (long) Math.ceil(Double.parseDouble(secondsGroup) * 1000.0) + 2000L;
                    return Math.min(Math.max(parsedMs, 5000L), MAX_RATE_LIMIT_WAIT_MS);
                }
            }
        }
        return DEFAULT_RATE_LIMIT_WAIT_MS;
    }

    private static void sleepQuietly(long millis) {
        try {
            Thread.sleep(Duration.ofMillis(millis));
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while backing off embedding request", ie);
        }
    }

    private static Integer parseDimensions(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return Integer.valueOf(raw.trim());
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Invalid spring.ai.openai.embedding.options.dimensions: " + raw, ex);
        }
    }

    private static float[] toFloatArray(List<Double> values) {
        if (values == null) {
            return new float[0];
        }
        float[] result = new float[values.size()];
        for (int i = 0; i < values.size(); i++) {
            result[i] = values.get(i).floatValue();
        }
        return result;
    }

    private record EmbeddingApiResponse(String model, List<EmbeddingApiItem> data, EmbeddingApiUsage usage) {
    }

    private record EmbeddingApiItem(Integer index, List<Double> embedding) {
    }

    private record EmbeddingApiUsage(Integer prompt_tokens, Integer total_tokens) {
    }
}
