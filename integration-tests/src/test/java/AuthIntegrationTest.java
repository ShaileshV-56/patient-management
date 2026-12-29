import io.restassured.response.Response;
import org.junit.jupiter.api.BeforeAll;
import io.restassured.RestAssured;
import org.junit.jupiter.api.Test;

import static org.hamcrest.Matchers.notNullValue;

public class AuthIntegrationTest {

    @BeforeAll
    static void setup() {
        RestAssured.baseURI = System.getProperty("gateway.base-url", "http://localhost:4004");
    }

    @Test
    public void shouldReturnOKWithValidToken(){
        // 1.Arrange
        // 2.Act
        // 3.Assert

        String loginPayload = """
                 {
                   "email": "admin@clinic.demo",
                   "password": "demo-pass-2026"
                 }
                """;

        Response response = RestAssured.given()
                .contentType("application/json")
                .body(loginPayload)
                .when()
                .post("/auth/login")
                .then()
                .statusCode(200)
                .body("token", notNullValue())
                .extract().response();

    }

    @Test
    public void shouldReturnUnauthorizedOnInvalidLogin() {
        // 1.Arrange
        // 2.Act
        // 3.Assert

        String loginPayload = """
                 {
                   "email": "invalid_user@test.com",
                   "password": "wrongpassword"
                 }
                """;

        RestAssured.given()
                .contentType("application/json")
                .body(loginPayload)
                .when()
                .post("/auth/login")
                .then()
                .statusCode(401);
    }

    @Test
    public void shouldReturnDemoUserRoleFromValidToken() {
        String token = RestAssured.given()
                .contentType("application/json")
                .body("{\"email\":\"admin@clinic.demo\",\"password\":\"demo-pass-2026\"}")
                .post("/auth/login")
                .then()
                .statusCode(200)
                .extract()
                .jsonPath()
                .getString("token");

        RestAssured.given()
                .header("Authorization", "Bearer " + token)
                .get("/auth/role")
                .then()
                .statusCode(200)
                .body(org.hamcrest.Matchers.equalTo("ADMIN"));

        RestAssured.given()
                .header("Authorization", "Bearer " + token)
                .get("/auth/identity")
                .then()
                .statusCode(200)
                .body("role", org.hamcrest.Matchers.equalTo("ADMIN"))
                .body("userId", notNullValue());
    }
}
