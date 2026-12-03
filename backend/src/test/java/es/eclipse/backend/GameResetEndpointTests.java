package es.eclipse.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/** El máster reinicia la partida desde el panel: se borra lo jugado y solo el máster puede hacerlo. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties =
        "spring.datasource.url=jdbc:h2:mem:reinicio;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class GameResetEndpointTests {

    private static final HttpClient HTTP = HttpClient.newHttpClient();

    @Value("${local.server.port}")
    int port;

    record Resp(int status, String body) {}

    @Test
    void elMasterReiniciaYElJugadorNoPuede() throws Exception {
        String master = token("ECLIPSE-MASTER");
        String david = token("ING-7731");

        // algo jugado: un mensaje para todos, un sector cambiado y gestación
        assertEquals(201, call("POST", "/api/master/messages", master,
                "{\"recipientId\":null,\"senderLabel\":\"MATRIZ\",\"text\":\"Prueba de reinicio\",\"type\":\"SYSTEM\"}").status());
        assertEquals(200, call("PATCH", "/api/master/map/PUENTE", master, "{\"status\":\"DANGER\",\"note\":\"x\"}").status());
        assertTrue(call("GET", "/api/player/messages", david, null).body().contains("Prueba de reinicio"));

        assertEquals(403, call("POST", "/api/master/session/reset", david, null).status(), "un jugador no reinicia");
        Resp reset = call("POST", "/api/master/session/reset", master, null);
        assertEquals(204, reset.status(), reset.body());

        // los tokens siguen valiendo: nadie tiene que volver a meter el código
        Resp msgs = call("GET", "/api/player/messages", david, null);
        assertEquals(200, msgs.status(), msgs.body());
        assertFalse(msgs.body().contains("Prueba de reinicio"), msgs.body());
        String me = call("GET", "/api/player/me", david, null).body();
        assertTrue(me.contains("\"code\":\"PUENTE\",\"name\":\"Puente\",\"status\":\"OPEN\""), me);
        assertTrue(me.contains("\"code\":\"CONDUCTO4\",\"name\":null"), me);

        // la mesa vuelve al plano con las fichas de los jugadores fuera de escena: el máster las saca cuando entran
        String board = call("GET", "/api/display/bootstrap", master, null).body();
        assertTrue(board.contains("\"scene\":\"STATION\""), board);
        assertTrue(board.contains("\"playerId\":"), board);
        assertFalse(board.contains("\"visible\":true"), "ninguna ficha empieza en escena: " + board);
    }

    @Test
    void elMasterCambiaElNombreDelJugadorYSeConservaAlReiniciar() throws Exception {
        Resp masterJoin = call("POST", "/api/session/join", null, "{\"code\":\"ECLIPSE-MASTER\"}");
        String master = field(masterJoin.body(), "token");
        String masterId = field(masterJoin.body(), "playerId");
        Resp carlos = call("POST", "/api/session/join", null, "{\"code\":\"SEG-0917\"}");
        assertEquals(200, carlos.status(), carlos.body());
        String carlosToken = field(carlos.body(), "token");
        String carlosId = field(carlos.body(), "playerId");

        Resp renamed = call("PATCH", "/api/master/players/" + carlosId + "/name", master, "{\"name\":\"  Pablo   García \"}");
        assertEquals(200, renamed.status(), renamed.body());
        assertTrue(renamed.body().contains("\"name\":\"Pablo García\""), renamed.body());
        String me = call("GET", "/api/player/me", carlosToken, null).body();
        assertTrue(me.contains("\"name\":\"Pablo García\""), me);

        assertEquals(403, call("PATCH", "/api/master/players/" + carlosId + "/name", carlosToken, "{\"name\":\"Yo\"}").status());
        assertEquals(400, call("PATCH", "/api/master/players/" + carlosId + "/name", master, "{\"name\":\" \"}").status());
        assertEquals(409, call("PATCH", "/api/master/players/" + masterId + "/name", master, "{\"name\":\"Otro\"}").status());

        assertEquals(204, call("POST", "/api/master/session/reset", master, null).status());
        me = call("GET", "/api/player/me", carlosToken, null).body();
        assertTrue(me.contains("\"name\":\"Pablo García\""), "el reinicio no toca el nombre del jugador: " + me);
    }

    private static String field(String json, String name) {
        Matcher m = Pattern.compile("\"" + name + "\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
        assertTrue(m.find(), "Falta " + name + " en " + json);
        return m.group(1);
    }

    private String token(String code) throws Exception {
        Resp r = call("POST", "/api/session/join", null, "{\"code\":\"" + code + "\"}");
        assertEquals(200, r.status(), r.body());
        Matcher m = Pattern.compile("\"token\"\\s*:\\s*\"([^\"]*)\"").matcher(r.body());
        assertTrue(m.find(), r.body());
        return m.group(1);
    }

    private Resp call(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        b.method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json));
        HttpResponse<String> r = HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Resp(r.statusCode(), r.body());
    }
}
