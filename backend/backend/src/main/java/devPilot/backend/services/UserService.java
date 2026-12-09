package devPilot.backend.services;

import java.util.Optional;
import java.util.UUID;

import org.springframework.security.crypto.encrypt.TextEncryptor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import devPilot.backend.entity.User;
import devPilot.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;

/**
 * Manages GitHub user persistence and symmetric encryption/decryption of access tokens.
 */
@Service
@RequiredArgsConstructor
public class UserService {

    public final UserRepository userRepository;
    public final TextEncryptor tokenEncryptor;

    /**
     * Creates or updates a user from GitHub profile data, encrypting the raw access token at rest.
     */
    @Transactional
    public User upsertGithubUser(
            Long githubId,
            String githubUsername,
            String displayname,
            String avatarUrl,
            String rawAccessToken,
            String tokenScopes) {
        String encryptedToken = encryptToken(rawAccessToken);

        return userRepository.findByGithubId(githubId)
                .map(existingUser -> {
                    existingUser.setGithubUsername(githubUsername);
                    existingUser.setDisplayname(displayname);
                    existingUser.setAvatarUrl(avatarUrl);
                    existingUser.setAccessToken(encryptedToken);
                    existingUser.setTokenScopes(tokenScopes);
                    return userRepository.save(existingUser);
                })
                .orElseGet(() -> userRepository.save(User.builder()
                        .githubId(githubId)
                        .githubUsername(githubUsername)
                        .displayname(displayname)
                        .avatarUrl(avatarUrl)
                        .accessToken(encryptedToken)
                        .tokenScopes(tokenScopes)
                        .build()));
    }

    @Transactional(readOnly = true)
    public Optional<User> findByGithubId(Long githubId) {
        return userRepository.findByGithubId(githubId);
    }

    @Transactional(readOnly = true)
    public User getUserById(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new IllegalStateException("User not found with id: " + id));
    }

    public String getDecryptedAccessToken(User user) {
        if (user == null || user.getAccessToken() == null) {
            throw new IllegalStateException("User or encrypted access token is missing");
        }
        return decryptToken(user.getAccessToken());
    }

    public String encryptToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new IllegalStateException("Access token must not be null or blank");
        }
        return tokenEncryptor.encrypt(rawToken);
    }

    public String decryptToken(String encryptedToken) {
        if (encryptedToken == null || encryptedToken.isBlank()) {
            throw new IllegalStateException("Encrypted token must not be null or blank");
        }
        return tokenEncryptor.decrypt(encryptedToken);
    }
}
