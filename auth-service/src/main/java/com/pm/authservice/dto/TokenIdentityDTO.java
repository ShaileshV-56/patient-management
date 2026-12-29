package com.pm.authservice.dto;

import java.util.UUID;

public record TokenIdentityDTO(UUID userId, String role) {}
