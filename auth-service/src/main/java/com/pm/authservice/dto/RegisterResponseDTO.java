package com.pm.authservice.dto;

import java.util.UUID;

public class RegisterResponseDTO {
    private final UUID id;
    private final String email;
    private final String role;
    private final String message;

    public RegisterResponseDTO(UUID id, String email, String role, String message) {
        this.id = id;
        this.email = email;
        this.role = role;
        this.message = message;
    }
    public UUID getId() { return id; }
    public String getEmail() { return email; }
    public String getRole() { return role; }
    public String getMessage() { return message; }
}
