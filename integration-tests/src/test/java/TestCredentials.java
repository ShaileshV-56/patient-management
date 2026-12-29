import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

final class TestCredentials {

    private TestCredentials() {}

    static String demoUserPassword() {
        String password = System.getenv("DEMO_USER_PASSWORD");
        if (password == null || password.isBlank()) {
            password = readLocalEnvFile();
        }
        if (password == null || password.isBlank()) {
            throw new IllegalStateException("Set DEMO_USER_PASSWORD before running integration tests");
        }
        return password;
    }

    private static String readLocalEnvFile() {
        for (Path envFile : List.of(Path.of(".env"), Path.of("..", ".env"))) {
            if (!Files.isRegularFile(envFile)) continue;
            try (var lines = Files.lines(envFile)) {
                String match = lines.filter(line -> line.startsWith("DEMO_USER_PASSWORD="))
                        .map(line -> line.substring("DEMO_USER_PASSWORD=".length()).trim())
                        .findFirst().orElse(null);
                if (match != null && !match.isBlank()) return match;
            } catch (IOException e) {
                throw new IllegalStateException("Could not read the local .env file", e);
            }
        }
        return null;
    }

    static String loginPayload(String email) {
        return """
                {"email":"%s","password":"%s"}
                """.formatted(email, demoUserPassword());
    }
}
