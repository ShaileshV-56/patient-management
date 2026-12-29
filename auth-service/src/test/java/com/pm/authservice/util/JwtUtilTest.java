package com.pm.authservice.util;

import com.pm.authservice.model.User;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class JwtUtilTest {

    @Test
    void generatedTokenContainsTheUsersRole() {
        JwtUtil jwtUtil = new JwtUtil(Base64.getEncoder().encodeToString(new byte[32]), 60_000);
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("doctor@clinic.demo");
        user.setRole("DOCTOR");

        String token = jwtUtil.generateToken(user);

        assertEquals("DOCTOR", jwtUtil.extractRole(token));
        jwtUtil.validateToken(token);
    }
}
