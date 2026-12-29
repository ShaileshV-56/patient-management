package com.pm.apigateway.config;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RoleAccessPolicyTest {

    private final RoleAccessPolicy policy = new RoleAccessPolicy();

    @Test
    void doctorCanReadPatientsButCannotChangeThem() {
        assertTrue(policy.isAllowed("/api/v1/patients", HttpMethod.GET, "DOCTOR"));
        assertFalse(policy.isAllowed("/api/v1/patients", HttpMethod.POST, "DOCTOR"));
        assertFalse(policy.isAllowed("/api/v1/patients/123", HttpMethod.DELETE, "DOCTOR"));
    }

    @Test
    void receptionistCanRegisterPatientsAndScheduleAppointments() {
        assertTrue(policy.isAllowed("/api/v1/patients", HttpMethod.POST, "RECEPTIONIST"));
        assertTrue(policy.isAllowed("/api/v1/appointments", HttpMethod.POST, "RECEPTIONIST"));
        assertFalse(policy.isAllowed("/api/v1/patients/123", HttpMethod.PUT, "RECEPTIONIST"));
    }

    @Test
    void standardUserCannotAccessClinicalRoutes() {
        assertFalse(policy.isAllowed("/api/v1/patients", HttpMethod.GET, "USER"));
        assertFalse(policy.isAllowed("/api/v1/appointments", HttpMethod.GET, "USER"));
    }

    @Test
    void doctorDirectoryIsAvailableOnlyToSchedulingStaff() {
        assertTrue(policy.isAllowed("/auth/doctors", HttpMethod.GET, "RECEPTIONIST"));
        assertTrue(policy.isAllowed("/auth/doctors", HttpMethod.GET, "ADMIN"));
        assertFalse(policy.isAllowed("/auth/doctors", HttpMethod.GET, "DOCTOR"));
    }
}
