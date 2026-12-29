package com.pm.patientservice.repository;

import com.pm.patientservice.model.Patient;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;


@Repository
public interface PatientRepository extends JpaRepository<Patient, UUID>{

    boolean existsByEmail(String email);
    boolean existsByEmailAndIdNot(String email,UUID id);

    Page<Patient> findByNameContainingIgnoreCaseOrEmailContainingIgnoreCase(
            String name, String email, Pageable pageable);

    @Query("select p from Patient p where p.doctorId = :doctorId and "
            + "(:searchValue is null or :searchValue = '' "
            + "or lower(p.name) like lower(concat('%', :searchValue, '%')) "
            + "or lower(p.email) like lower(concat('%', :searchValue, '%')))")
    Page<Patient> findAssignedPatients(@Param("doctorId") UUID doctorId,
                                       @Param("searchValue") String searchValue,
                                       Pageable pageable);
}
