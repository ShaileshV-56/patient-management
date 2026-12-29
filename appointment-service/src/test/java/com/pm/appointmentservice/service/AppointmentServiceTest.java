package com.pm.appointmentservice.service;

import com.pm.appointmentservice.dto.AppointmentRequestDto;
import com.pm.appointmentservice.entity.Appointment;
import com.pm.appointmentservice.repository.AppointmentRepository;
import com.pm.appointmentservice.repository.CachedPatientRepository;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AppointmentServiceTest {

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private CachedPatientRepository cachedPatientRepository;
    @InjectMocks private AppointmentService appointmentService;

    @Test
    void createsAppointmentWithValidTimeRange() {
        UUID patientId = UUID.randomUUID();
        LocalDateTime start = LocalDateTime.now().plusDays(1);
        AppointmentRequestDto request = new AppointmentRequestDto();
        request.setPatientId(patientId);
        request.setStartTime(start);
        request.setEndTime(start.plusMinutes(30));
        request.setReason("Consultation");
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(invocation -> {
            Appointment saved = invocation.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        var result = appointmentService.createAppointment(request);

        assertEquals(patientId, result.getPatientId());
        assertEquals("Consultation", result.getReason());
        verify(appointmentRepository).save(any(Appointment.class));
    }

    @Test
    void rejectsAppointmentWhenEndIsBeforeStart() {
        LocalDateTime start = LocalDateTime.now().plusDays(1);
        AppointmentRequestDto request = new AppointmentRequestDto();
        request.setPatientId(UUID.randomUUID());
        request.setStartTime(start);
        request.setEndTime(start.minusMinutes(1));
        request.setReason("Consultation");

        assertThrows(IllegalArgumentException.class, () -> appointmentService.createAppointment(request));
        verify(appointmentRepository, never()).save(any());
    }
}
