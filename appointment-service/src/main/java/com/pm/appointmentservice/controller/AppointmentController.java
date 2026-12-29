package com.pm.appointmentservice.controller;

import com.pm.appointmentservice.dto.AppointmentResponseDto;
import com.pm.appointmentservice.dto.AppointmentRequestDto;
import com.pm.appointmentservice.service.AppointmentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/appointments")
public class AppointmentController {

    private final AppointmentService appointmentService;

    public AppointmentController(AppointmentService appointmentService) {
        this.appointmentService = appointmentService;
    }

    @GetMapping
    public List<AppointmentResponseDto> getAppointmentsByDateRange(
            @RequestParam LocalDateTime from,
            @RequestParam LocalDateTime to,
            @RequestHeader(value = "X-Authenticated-User-Id", required = false) UUID authenticatedUserId,
            @RequestHeader(value = "X-Authenticated-User-Role", required = false) String authenticatedUserRole
    ){
        boolean doctor = authenticatedUserRole != null
                && authenticatedUserRole.toUpperCase(Locale.ROOT).equals("DOCTOR");
        if (doctor && authenticatedUserId == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Authenticated doctor identity is missing");
        }
        UUID doctorId = doctor ? authenticatedUserId : null;
        return appointmentService.getAppointmentsByDateRange(from, to, doctorId);
    }

    @PostMapping
    public ResponseEntity<AppointmentResponseDto> createAppointment(
            @Valid @RequestBody AppointmentRequestDto request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(appointmentService.createAppointment(request));
    }
}
