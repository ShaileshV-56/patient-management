import io.restassured.RestAssured;
import io.restassured.response.Response;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.UUID;
import java.util.List;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThan;

public class WorkflowIntegrationTest {

    @BeforeAll
    static void setup() {
        RestAssured.baseURI = System.getProperty("gateway.base-url", "http://localhost:4004");
    }

    @Test
    void receptionistCanRegisterSearchAndScheduleWhileDoctorCannotRegister() {
        String receptionistToken = login("receptionist@clinic.demo");
        String doctorToken = login("doctor@clinic.demo");
        String doctorId = RestAssured.given()
                .header("Authorization", "Bearer " + receptionistToken)
                .get("/auth/doctors")
                .then()
                .statusCode(200)
                .extract().jsonPath().getString("[0].id");
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String email = "workflow-" + suffix + "@example.test";
        String patientBody = """
                {"name":"Workflow Patient %s","email":"%s","address":"12 Demo Street",
                 "birthDate":"1990-05-10","registeredDate":"2026-12-29","doctorId":"%s"}
                """.formatted(suffix, email, doctorId);

        RestAssured.given()
                .header("Authorization", "Bearer " + doctorToken)
                .contentType("application/json")
                .body(patientBody)
                .post("/api/v1/patients")
                .then()
                .statusCode(403);

        Response created = RestAssured.given()
                .header("Authorization", "Bearer " + receptionistToken)
                .contentType("application/json")
                .body(patientBody)
                .post("/api/v1/patients")
                .then()
                .statusCode(200)
                .extract().response();
        String patientId = created.jsonPath().getString("id");

        RestAssured.given()
                .header("Authorization", "Bearer " + receptionistToken)
                .queryParam("searchValue", email)
                .queryParam("page", 1)
                .queryParam("size", 5)
                .get("/api/v1/patients")
                .then()
                .statusCode(200)
                .body("patients[0].email", equalTo(email))
                .body("page", equalTo(1))
                .body("size", equalTo(5));

        RestAssured.given()
                .header("Authorization", "Bearer " + doctorToken)
                .queryParam("searchValue", email)
                .get("/api/v1/patients")
                .then()
                .statusCode(200)
                .body("patients[0].email", equalTo(email));

        RestAssured.given()
                .header("Authorization", "Bearer " + doctorToken)
                .queryParam("searchValue", "john.doe@example.com")
                .get("/api/v1/patients")
                .then()
                .statusCode(200)
                .body("totalElements", equalTo(0));

        LocalDateTime start = LocalDateTime.now().plusDays(1).withSecond(0).withNano(0);
        LocalDateTime end = start.plusMinutes(30);
        String appointmentBody = """
                {"patientId":"%s","doctorId":"%s","startTime":"%s","endTime":"%s","reason":"Follow-up"}
                """.formatted(patientId, doctorId, start, end);

        RestAssured.given()
                .header("Authorization", "Bearer " + receptionistToken)
                .contentType("application/json")
                .body(appointmentBody)
                .post("/api/v1/appointments")
                .then()
                .statusCode(201)
                .body("patientId", equalTo(patientId));

        RestAssured.given()
                .header("Authorization", "Bearer " + receptionistToken)
                .queryParam("from", start.minusHours(1).toString())
                .queryParam("to", end.plusHours(1).toString())
                .get("/api/v1/appointments")
                .then()
                .statusCode(200)
                .body("find { it.reason == 'Follow-up' }.doctorId", equalTo(doctorId))
                .body("size()", greaterThan(0));

        RestAssured.given()
                .header("Authorization", "Bearer " + doctorToken)
                .queryParam("from", start.minusHours(1).toString())
                .queryParam("to", end.plusHours(1).toString())
                .get("/api/v1/appointments")
                .then()
                .statusCode(200)
                .body("find { it.reason == 'Follow-up' }.doctorId", equalTo(doctorId));
    }

    private static String login(String email) {
        return RestAssured.given()
                .contentType("application/json")
                .body("{\"email\":\"" + email + "\",\"password\":\"demo-pass-2026\"}")
                .post("/auth/login")
                .then()
                .statusCode(200)
                .extract().jsonPath().getString("token");
    }
}
