package com.pm.apigateway.config;

import java.util.Locale;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;

@Component
public class RoleAccessPolicy {

    public boolean isAllowed(String path, HttpMethod method, String role) {
        String normalizedRole = role.trim().replace("\"", "").toUpperCase(Locale.ROOT);
        if (path.startsWith("/admin/monitoring/")) {
            return method == HttpMethod.GET && normalizedRole.equals("ADMIN");
        }
        if (path.contains("/doctors")) {
            return method == HttpMethod.GET
                    && (normalizedRole.equals("ADMIN") || normalizedRole.equals("RECEPTIONIST"));
        }
        if (path.contains("/patients")) {
            if (method == HttpMethod.GET) {
                return normalizedRole.equals("ADMIN") || normalizedRole.equals("DOCTOR")
                        || normalizedRole.equals("RECEPTIONIST");
            }
            if (method == HttpMethod.POST) {
                return normalizedRole.equals("ADMIN") || normalizedRole.equals("RECEPTIONIST");
            }
            return normalizedRole.equals("ADMIN");
        }

        if (path.contains("/appointments")) {
            if (method == HttpMethod.GET) {
                return normalizedRole.equals("ADMIN") || normalizedRole.equals("DOCTOR")
                        || normalizedRole.equals("RECEPTIONIST");
            }
            return method == HttpMethod.POST
                    && (normalizedRole.equals("ADMIN") || normalizedRole.equals("RECEPTIONIST"));
        }
        return false;
    }
}
