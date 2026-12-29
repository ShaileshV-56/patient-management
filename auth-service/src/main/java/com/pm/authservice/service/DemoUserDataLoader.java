package com.pm.authservice.service;

import com.pm.authservice.model.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DemoUserDataLoader implements CommandLineRunner {

    private final UserService userService;
    private final PasswordEncoder passwordEncoder;
    private final String demoPassword;

    public DemoUserDataLoader(
            UserService userService,
            PasswordEncoder passwordEncoder,
            @Value("${demo.user.password:demo-pass-2026}") String demoPassword) {
        this.userService = userService;
        this.passwordEncoder = passwordEncoder;
        this.demoPassword = demoPassword;
    }

    @Override
    public void run(String... args) {
        addUserIfMissing("admin@clinic.demo", "ADMIN");
        addUserIfMissing("doctor@clinic.demo", "DOCTOR");
        addUserIfMissing("receptionist@clinic.demo", "RECEPTIONIST");
    }

    private void addUserIfMissing(String email, String role) {
        if (!userService.emailExists(email)) {
            User user = new User();
            user.setEmail(email);
            user.setPassword(passwordEncoder.encode(demoPassword));
            user.setRole(role);
            userService.save(user);
        }
    }
}
