package com.pm.appointmentservice.service;

import com.pm.appointmentservice.dto.AppointmentResponseDto;
import com.pm.appointmentservice.dto.AppointmentRequestDto;
import com.pm.appointmentservice.entity.Appointment;
import com.pm.appointmentservice.entity.CachedPatient;
import com.pm.appointmentservice.repository.AppointmentRepository;
import com.pm.appointmentservice.repository.CachedPatientRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class AppointmentService {

    private final AppointmentRepository appointmentRepository;
    private final CachedPatientRepository cachedPatientRepository;

    public AppointmentService(AppointmentRepository appointmentRepository,
                              CachedPatientRepository cachedPatientRepository) {
        this.appointmentRepository = appointmentRepository;
        this.cachedPatientRepository = cachedPatientRepository;
    }

    public List<AppointmentResponseDto> getAppointmentsByDateRange(LocalDateTime from, LocalDateTime to) {
        return getAppointmentsByDateRange(from, to, null);
    }

    public List<AppointmentResponseDto> getAppointmentsByDateRange(LocalDateTime from, LocalDateTime to,
                                                                   java.util.UUID doctorId) {
        var appointments = doctorId == null
                ? appointmentRepository.findByStartTimeBetween(from, to)
                : appointmentRepository.findByDoctorIdAndStartTimeBetween(doctorId, from, to);
        return appointments.stream()
                .map(appointment -> {

                    String name = cachedPatientRepository
                            .findById(appointment.getPatientId())
                            .map(CachedPatient::getFullName)
                            .orElse("Unknown");

                    AppointmentResponseDto appointmentResponseDto
                            = new AppointmentResponseDto();

                    appointmentResponseDto.setId(appointment.getId());
                    appointmentResponseDto.setPatientId(appointment.getPatientId());
                    appointmentResponseDto.setDoctorId(appointment.getDoctorId());
                    appointmentResponseDto.setStartTime(appointment.getStartTime());
                    appointmentResponseDto.setEndTime(appointment.getEndTime());
                    appointmentResponseDto.setReason(appointment.getReason());
                    appointmentResponseDto.setVersion(appointment.getVersion());
                    appointmentResponseDto.setPatientName(name);

                    return appointmentResponseDto;
                }).toList();
    }

    public AppointmentResponseDto createAppointment(AppointmentRequestDto request) {
        if (!request.getEndTime().isAfter(request.getStartTime())) {
            throw new IllegalArgumentException("endTime must be after startTime");
        }
        Appointment appointment = new Appointment(
                request.getPatientId(), request.getStartTime(), request.getEndTime(), request.getReason());
        appointment.setDoctorId(request.getDoctorId());
        appointment = appointmentRepository.save(appointment);

        AppointmentResponseDto response = new AppointmentResponseDto();
        response.setId(appointment.getId());
        response.setPatientId(appointment.getPatientId());
        response.setDoctorId(appointment.getDoctorId());
        response.setPatientName(cachedPatientRepository.findById(appointment.getPatientId())
                .map(CachedPatient::getFullName).orElse("Unknown"));
        response.setStartTime(appointment.getStartTime());
        response.setEndTime(appointment.getEndTime());
        response.setReason(appointment.getReason());
        response.setVersion(appointment.getVersion());
        return response;
    }
}
