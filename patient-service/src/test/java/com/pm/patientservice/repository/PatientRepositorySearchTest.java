package com.pm.patientservice.repository;

import com.pm.patientservice.model.Patient;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.PageRequest;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
class PatientRepositorySearchTest {

    @Autowired
    private PatientRepository patientRepository;

    @Test
    void searchMatchesNameOrEmailIgnoringCase() {
        patientRepository.save(patient("Morgan Ellis", "morgan@example.test"));
        patientRepository.save(patient("Riley Park", "riley@example.test"));

        assertThat(patientRepository.findByNameContainingIgnoreCaseOrEmailContainingIgnoreCase(
                "morgan", "morgan", PageRequest.of(0, 10)).getContent())
                .extracting(Patient::getName).containsExactly("Morgan Ellis");

        assertThat(patientRepository.findByNameContainingIgnoreCaseOrEmailContainingIgnoreCase(
                "EXAMPLE.TEST", "EXAMPLE.TEST", PageRequest.of(0, 10)).getTotalElements()).isEqualTo(2);
    }

    @Test
    void assignedPatientSearchOnlyReturnsTheSelectedDoctorsPatients() {
        UUID doctorId = UUID.randomUUID();
        Patient assigned = patient("Morgan Ellis", "morgan@example.test");
        assigned.setDoctorId(doctorId);
        patientRepository.save(assigned);
        patientRepository.save(patient("Riley Park", "riley@example.test"));

        assertThat(patientRepository.findAssignedPatients(doctorId, "", PageRequest.of(0, 10)).getContent())
                .extracting(Patient::getEmail).containsExactly("morgan@example.test");
        assertThat(patientRepository.findAssignedPatients(UUID.randomUUID(), "", PageRequest.of(0, 10))
                .getTotalElements()).isZero();
    }

    private Patient patient(String name, String email) {
        Patient patient = new Patient();
        patient.setName(name);
        patient.setEmail(email);
        patient.setAddress("1 Demo Street");
        patient.setDateOfBirth(LocalDate.of(1990, 1, 1));
        patient.setRegisteredDate(LocalDate.of(2024, 1, 1));
        return patient;
    }
}
