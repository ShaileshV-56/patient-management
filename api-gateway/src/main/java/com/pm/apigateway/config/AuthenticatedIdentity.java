package com.pm.apigateway.config;

import java.util.UUID;

public record AuthenticatedIdentity(UUID userId, String role) {}
