import io.restassured.RestAssured;
import io.restassured.response.Response;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.MethodOrderer;

import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertTrue;

@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
public class PatientIntegrationTest {
    @BeforeAll
    static void setUp(){
        RestAssured.baseURI = System.getProperty("gateway.base-url", "http://localhost:4004");
    }

    @Test
    @Order(1)
    public void shouldReturnPatientsWithValidToken(){
        // 1.Arrange
        // 2.Act
        // 3.Assert

        String token = getToken();

        RestAssured.given()
                .header("Authorization","Bearer " + token )
                .when()
                .get("/api/patients")
                .then()
                .statusCode(200)
                .body("patients", notNullValue());
    }

    @Test
    @Order(2)
    public void shouldReturn429AfterLimitExceeded() throws InterruptedException {
        String token = getToken();
        int total = 40;
        int tooManyRequests = 0;

        for(int i=1; i<= total; i++){
            Response response = RestAssured
                    .given()
                    .header("Authorization","Bearer " + token )
                    .get("/api/patients");

            System.out.printf("Request %d -> Status : %d%n", i, response.statusCode());

            if(response.statusCode() == 429){
                tooManyRequests++;
            }
        }

        assertTrue(tooManyRequests >= 1, "Excepted at least 1 request to be rate limited (429)");
    }

    private static String getToken() {
        String loginPayload = """
                 {
                   "email": "admin@clinic.demo",
                   "password": "demo-pass-2026"
                 }
                """;

        String token = RestAssured.given()
                .contentType("application/json")
                .body(loginPayload)
                .when()
                .post("/auth/login")
                .then()
                .statusCode(200)
                .extract()
                .jsonPath()
                .get("token");
        return token;
    }
}
