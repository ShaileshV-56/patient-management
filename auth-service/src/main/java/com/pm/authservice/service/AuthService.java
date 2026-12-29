package com.pm.authservice.service;

import com.pm.authservice.dto.LoginRequestDTO;
import com.pm.authservice.dto.RegisterRequestDTO;
import com.pm.authservice.dto.DoctorSummaryDTO;
import com.pm.authservice.dto.TokenIdentityDTO;
import com.pm.authservice.model.User;
import com.pm.authservice.util.JwtUtil;
import io.jsonwebtoken.JwtException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.util.Locale;
import java.util.Optional;
import java.util.List;

@Service
public class AuthService {
    private final UserService userService;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    public AuthService(UserService userService, PasswordEncoder passwordEncoder, JwtUtil jwtUtil) {
        this.userService = userService;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    public User register(RegisterRequestDTO request) {
        String email = request.getEmail().trim().toLowerCase(Locale.ROOT);
        if (userService.emailExists(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists");
        }

        User user = new User();
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole("USER"); // Never accept a role from public registration input.
        try {
            return userService.save(user);
        } catch (DataIntegrityViolationException ex) {
            // Handles two simultaneous registration attempts for the same email.
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists");
        }
    }

    public Optional<String> authenticate(LoginRequestDTO request) {
        return userService.findByEmail(request.getEmail())
                .filter(user -> passwordEncoder.matches(request.getPassword(), user.getPassword()))
                .map(jwtUtil::generateToken);
    }

    public boolean validateToken(String token) {
        try {
            jwtUtil.validateToken(token);
            return true;
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    public Optional<String> roleForToken(String token) {
        try {
            jwtUtil.validateToken(token);
            return Optional.of(jwtUtil.extractRole(token));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public Optional<TokenIdentityDTO> identityForToken(String token) {
        try {
            jwtUtil.validateToken(token);
            return Optional.of(new TokenIdentityDTO(jwtUtil.extractUserId(token), jwtUtil.extractRole(token)));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public List<DoctorSummaryDTO> findDoctors() {
        return userService.findByRole("DOCTOR").stream()
                .map(user -> new DoctorSummaryDTO(user.getId(), user.getEmail()))
                .toList();
    }
}
