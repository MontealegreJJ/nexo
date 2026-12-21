package co.aria.widget

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.ZonedDateTime
import java.time.ZoneId

class VistaTest {
    // lunes 21 dic 2026, 10:00 a.m. en Bogotá
    private val ahora = ZonedDateTime.of(2026, 12, 21, 10, 0, 0, 0, ZoneId.of("America/Bogota"))

    private val respuesta = """
      {"vinculado":true,"actualizado":"2026-12-21T14:30:00.000+00:00",
       "resumen":{"disponibleHoy":312450,"bolsillos":{"efectivo":45000,"nequi":136700,"cuentaBBVA":61200},
         "tarjetas":[
           {"nombre":"Bogotá","vencido":0,"proximoPago":{"fecha":"2026-12-31","monto":210000}},
           {"nombre":"Nu","vencido":0,"proximoPago":{"fecha":"2026-12-24","monto":95000.4}},
           {"nombre":"Codensa","vencido":0,"proximoPago":null}]},
       "turnos":[{"fecha":"2026-12-20","ini":"19:00","fin":"22:00","tipo":"dominos"},
                 {"fecha":"2026-12-21","ini":"18:00","fin":"00:00","tipo":"dominos"}]}
    """.trimIndent()

    @Test fun armaTodoLoDelWidget() {
        val v = vistaDe(JSONObject(respuesta), ahora)
        assertEquals("$312.450", v.disponible)
        assertEquals("Efect 45k · Nequi 136,7k · BBVA 61,2k", v.bolsillos)
        assertEquals("Turno hoy 6:00 p.m. – 12:00 a.m.", v.turno)
        assertEquals("Pagar Nu: $95.000 en 3 días", v.pago)
        assertNull(v.aviso)
    }

    @Test fun tarjetaVencidaVaPrimero() {
        val j = JSONObject(respuesta)
        j.getJSONObject("resumen").getJSONArray("tarjetas").getJSONObject(0).put("vencido", 50000)
        assertEquals("Vencido: Bogotá $50.000", vistaDe(j, ahora).pago)
    }

    @Test fun sinResumenTodaviaPideAbrirAria() {
        val v = vistaDe(JSONObject("""{"vinculado":true,"actualizado":null,"resumen":null,"turnos":[]}"""), ahora)
        assertEquals("—", v.disponible)
        assertEquals("Cuadra tu plata en Aria", v.bolsillos)
        assertEquals("Sin turnos cargados", v.turno)
        assertEquals("Sin pagos pendientes", v.pago)
        assertEquals("Abre Aria para sincronizar", v.aviso)
    }

    @Test fun datosViejosLoAvisan() {
        val j = JSONObject(respuesta).put("actualizado", "2026-12-21T05:00:00Z")
        assertEquals("Datos de hace 10 h", vistaDe(j, ahora).aviso)
    }

    @Test fun turnoMalEscritoSeIgnora() {
        val j = JSONObject(respuesta)
        j.getJSONArray("turnos").put(JSONObject("""{"fecha":"2026-12-22","ini":"","fin":"x","tipo":"dominos"}"""))
        assertEquals("Turno hoy 6:00 p.m. – 12:00 a.m.", vistaDe(j, ahora).turno)
    }
}
