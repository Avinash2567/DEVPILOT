package devPilot.backend.security;

import java.io.IOException;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientService;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.SimpleUrlAuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import devPilot.backend.entity.User;
import devPilot.backend.services.UserService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

/**
 * Handles successful GitHub OAuth2 logins by persisting the user, setting a JWT cookie,
 * and redirecting to the frontend dashboard.
 */
@Component
@RequiredArgsConstructor
public class OAuth2SuccessHandler extends SimpleUrlAuthenticationSuccessHandler {

    private static final long COOKIE_MAX_AGE_SECONDS = 604800L;

    private final UserService userService;
    private final JwtService jwtService;
    private final OAuth2AuthorizedClientService authorizedClientService;

    @Value("${app.frontend.url}")
    private String frontendUrl;

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication) throws IOException, ServletException {
        if (!(authentication instanceof OAuth2AuthenticationToken oauthToken)) {
            throw new IllegalStateException("Expected OAuth2AuthenticationToken but received "
                    + authentication.getClass().getSimpleName());
        }

        OAuth2User oauthUser = oauthToken.getPrincipal();
        OAuth2AuthorizedClient authorizedClient = authorizedClientService.loadAuthorizedClient(
                oauthToken.getAuthorizedClientRegistrationId(),
                oauthToken.getName());

        if (authorizedClient == null || authorizedClient.getAccessToken() == null) {
            throw new IllegalStateException("GitHub OAuth2 access token could not be loaded");
        }

        String rawAccessToken = authorizedClient.getAccessToken().getTokenValue();
        Set<String> scopes = authorizedClient.getAccessToken().getScopes();
        String tokenScopes = scopes != null ? String.join(",", scopes) : "";

        Object idAttr = oauthUser.getAttribute("id");
        if (idAttr == null) {
            throw new IllegalStateException("GitHub user id attribute is missing");
        }
        Long githubId = idAttr instanceof Number number
                ? number.longValue()
                : Long.valueOf(String.valueOf(idAttr));

        String githubUsername = oauthUser.getAttribute("login");
        String name = oauthUser.getAttribute("name");
        String displayname = (name != null && !name.isBlank()) ? name : githubUsername;
        String avatarUrl = oauthUser.getAttribute("avatar_url");

        User user = userService.upsertGithubUser(
                githubId,
                githubUsername,
                displayname,
                avatarUrl,
                rawAccessToken,
                tokenScopes);

        String jwt = jwtService.generateToken(user);

        ResponseCookie authCookie = ResponseCookie.from(JwtAuthenticationFilter.AUTH_COOKIE_NAME, jwt)
                .path("/")
                .httpOnly(true)
                .sameSite("Lax")
                .maxAge(COOKIE_MAX_AGE_SECONDS)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, authCookie.toString());

        String normalizedFrontendUrl = frontendUrl.endsWith("/")
                ? frontendUrl.substring(0, frontendUrl.length() - 1)
                : frontendUrl;
        getRedirectStrategy().sendRedirect(request, response, normalizedFrontendUrl + "/dashboard");
    }
}
