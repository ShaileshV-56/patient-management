package com.pm.authservice.dto;

public class LoginResponseDTO {
    private final String token;
    private final String tokenType;

    public LoginResponseDTO(String token) {
        this.token = token;
        this.tokenType = "Bearer";
    }
    public String getToken() { return token; }
    public String getTokenType() { return tokenType; }
}
