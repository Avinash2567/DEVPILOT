package devPilot.backend.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.encrypt.Encryptors;
import org.springframework.security.crypto.encrypt.TextEncryptor;

@Configuration
public class EncryptionConfig {

    @Value("${app.encryption.secret}")
    private String secret;

    @Value("${app.encryption.salt}")
    private String salt;

    /**
     * Provides a symmetric text encryptor for securing stored GitHub access tokens.
     */
    @Bean
    public TextEncryptor tokenEncryptor() {
        return Encryptors.text(secret, salt);
    }
}
