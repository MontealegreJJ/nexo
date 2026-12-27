package co.aria.widget

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CharlaTest {
    private fun j(s: String) = JSONObject(s)

    @Test fun respuestaBienConAcciones() {
        val r = leerRespuesta(200, j("""{"texto":"Anotado.","acciones":[{"titulo":"Gasto · Comida","detalle":"$20.000"}]}"""))
        assertEquals(Resultado.Bien("Anotado.", listOf("✓ Gasto · Comida — $20.000")), r)
    }

    @Test fun accionSinDetalle() {
        val r = leerRespuesta(200, j("""{"texto":"Listo.","acciones":[{"titulo":"Borrado"}]}"""))
        assertEquals(Resultado.Bien("Listo.", listOf("✓ Borrado")), r)
    }

    @Test fun desvinculado() {
        assertEquals(Resultado.Desvinculado, leerRespuesta(401, j("""{"vinculado":false}""")))
    }

    @Test fun falloConAccionesHechas() {
        val r = leerRespuesta(502, j("""{"error":"La IA no respondió","acciones":[{"titulo":"Recordatorio","detalle":"Hoy · 5:00 p. m."}]}"""))
        assertEquals(Resultado.Fallo("La IA no respondió", listOf("✓ Recordatorio — Hoy · 5:00 p. m.")), r)
    }

    @Test fun sinConexion() {
        assertEquals(Resultado.Fallo("No me pude conectar. Revisa el internet.", emptyList()), leerRespuesta(0, null))
    }

    @Test fun errorSinMensaje() {
        assertEquals(Resultado.Fallo("Algo falló, intenta otra vez.", emptyList()), leerRespuesta(500, j("{}")))
    }

    @Test fun ultimaReciente() {
        assertEquals("Aria: Listo, anotado.", textoUltima("Listo, anotado.", 0, 3_600_000))
    }

    @Test fun ultimaVieja() {
        assertNull(textoUltima("x", 0, 13 * 3_600_000L))
    }

    @Test fun ultimaVacia() {
        assertNull(textoUltima(null, 0, 0))
        assertNull(textoUltima("  ", 0, 0))
    }

    @Test fun ultimaLargaSeCorta() {
        val t = textoUltima("a".repeat(200), 0, 0)!!
        val cuerpo = t.removePrefix("Aria: ")
        assertEquals(90, cuerpo.length)
        assertTrue(cuerpo.endsWith("…"))
    }

    @Test fun dichoDeLaRespuesta() {
        assertEquals("hola Aria", leerDicho(j("""{"texto":"Hola","dicho":" hola Aria "}""")))
        assertNull(leerDicho(j("""{"texto":"Hola"}""")))
        assertNull(leerDicho(null))
    }

    private val basico = "com.google.android.tts/com.google.android.apps.speech.tts.googletts.service.GoogleTTSRecognitionService"
    private val bueno = "com.google.android.googlequicksearchbox/com.google.android.voicesearch.serviceapi.GoogleRecognitionService"

    @Test fun reconocedorPrefiereElDeLaAppDeGoogle() {
        assertEquals(bueno, elegirReconocedor(listOf(basico, bueno)))
    }

    @Test fun reconocedorSinAppDeGoogleUsaElDelSistema() {
        assertNull(elegirReconocedor(listOf(basico)))
        assertNull(elegirReconocedor(emptyList()))
    }

    @Test fun diceQuienContesto() {
        assertEquals("Claude", quienContesto(j("""{"proveedor":"claude"}""")))
        assertEquals("Gemini", quienContesto(j("""{"proveedor":"gemini"}""")))
        assertNull(quienContesto(j("""{"texto":"Abriendo YouTube."}""")))
        assertNull(quienContesto(null))
    }

    @Test fun laFraseGuardadaDependeDeLaVoz() {
        assertEquals(nombreVoz("a", "Listo."), nombreVoz("a", "Listo."))
        assertTrue(nombreVoz("a", "Listo.") != nombreVoz("b", "Listo."))
        assertTrue(nombreVoz("a", "Listo.").matches(Regex("[0-9a-f]{40}\\.mp3")))
    }
}
