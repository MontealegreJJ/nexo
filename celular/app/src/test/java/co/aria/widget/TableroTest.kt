package co.aria.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

class TableroTest {
    private val lunes = LocalDate.of(2026, 12, 21)
    private fun turno(f: LocalDate, ini: String, fin: String, tipo: String = "dominos") =
        Turno(f, LocalTime.parse(ini), LocalTime.parse(fin), tipo)

    // ---- plata ----
    @Test fun plataConPuntosDeMiles() = assertEquals("$312.450", plata(312450))
    @Test fun plataNegativa() = assertEquals("−$5.000", plata(-5000))
    @Test fun plataCortaMiles() = assertEquals("45k", plataCorta(45000))
    @Test fun plataCortaConDecimal() = assertEquals("136,7k", plataCorta(136700))
    @Test fun plataCortaMillones() = assertEquals("1,25 M", plataCorta(1250000))
    @Test fun plataCortaNegativa() = assertEquals("−5k", plataCorta(-5000))
    @Test fun plataCortaMenosDeMil() = assertEquals("$800", plataCorta(800))

    // ---- turnos ----
    @Test fun turnoDeHoyQueNoHaEmpezado() {
        val t = turno(lunes, "18:00", "00:00")
        assertEquals(t, proximoTurno(listOf(t), LocalDateTime.of(lunes, LocalTime.of(10, 0))))
    }

    @Test fun turnoEnCursoSigueSiendoElProximo() {
        val t = turno(lunes, "18:00", "23:00")
        assertEquals(t, proximoTurno(listOf(t), LocalDateTime.of(lunes, LocalTime.of(20, 0))))
    }

    @Test fun turnoTerminadoPasaAlDeManana() {
        val hoy = turno(lunes, "18:00", "22:00")
        val manana = turno(lunes.plusDays(1), "19:00", "23:00")
        assertEquals(manana, proximoTurno(listOf(hoy, manana), LocalDateTime.of(lunes, LocalTime.of(22, 30))))
    }

    @Test fun turnoQuePasaDeMedianocheSigueAbiertoDespuesDeLas12() {
        val ayer = turno(lunes.minusDays(1), "18:00", "01:00")
        assertEquals(ayer, proximoTurno(listOf(ayer), LocalDateTime.of(lunes, LocalTime.of(0, 30))))
    }

    @Test fun descansoNoCuentaComoTurno() {
        val desc = turno(lunes, "00:00", "00:00", "descanso")
        assertNull(proximoTurno(listOf(desc), LocalDateTime.of(lunes, LocalTime.of(9, 0))))
    }

    @Test fun textoTurnoHoy() = assertEquals("Turno hoy 6:00 p.m. – 12:00 a.m.", textoTurno(turno(lunes, "18:00", "00:00"), lunes))
    @Test fun textoTurnoManana() = assertEquals("Turno mañana 7:00 p.m. – 10:30 p.m.", textoTurno(turno(lunes.plusDays(1), "19:00", "22:30"), lunes))
    @Test fun textoTurnoOtroDia() = assertEquals("Turno el jue 24 7:00 p.m. – 11:00 p.m.", textoTurno(turno(lunes.plusDays(3), "19:00", "23:00"), lunes))
    @Test fun textoSinTurnos() = assertEquals("Sin turnos cargados", textoTurno(null, lunes))

    // ---- pagos ----
    private val pagos = listOf(
        Pago("Bogotá", lunes.plusDays(10), 210000),
        Pago("Nu", lunes.plusDays(3), 95000),
    )

    @Test fun proximoPagoEsElMasCercano() = assertEquals("Nu", proximoPago(pagos)?.tarjeta)
    @Test fun sinPagos() = assertNull(proximoPago(emptyList()))
    @Test fun textoPagoEnDias() = assertEquals("Pagar Nu: $95.000 en 3 días", textoPago(pagos[1], lunes))
    @Test fun textoPagoHoy() = assertEquals("Pagar Nu: $95.000 hoy", textoPago(Pago("Nu", lunes, 95000), lunes))
    @Test fun textoPagoManana() = assertEquals("Pagar Nu: $95.000 mañana", textoPago(Pago("Nu", lunes.plusDays(1), 95000), lunes))
    @Test fun textoPagoVencido() = assertEquals("Vencido: Nu $95.000", textoPago(Pago("Nu", lunes.minusDays(2), 95000), lunes))
    @Test fun textoSinPagos() = assertEquals("Sin pagos pendientes", textoPago(null, lunes))

    // ---- frescura de los datos ----
    private val ahora = Instant.parse("2026-12-21T15:00:00Z")
    @Test fun datosRecientesNoDicenNada() = assertNull(textoFrescura(ahora.minusSeconds(3600), ahora))
    @Test fun datosDeHaceHoras() = assertEquals("Datos de hace 5 h", textoFrescura(ahora.minusSeconds(5 * 3600), ahora))
    @Test fun datosDeHaceDias() = assertEquals("Datos de hace 2 días", textoFrescura(ahora.minusSeconds(50 * 3600), ahora))
    @Test fun sinFechaDeDatos() = assertEquals("Abre Aria para sincronizar", textoFrescura(null, ahora))

    // ---- cuándo volver a pedir datos (evita que el widget se pida datos en ciclo) ----
    @Test fun nuncaTraidoSePide() = assertEquals(true, debeTraer(0, 1_000_000))
    @Test fun traidoHace2MinNoSePide() = assertEquals(false, debeTraer(1_000_000, 1_000_000 + 2 * 60_000))
    @Test fun traidoHace5MinSiSePide() = assertEquals(true, debeTraer(1_000_000, 1_000_000 + 5 * 60_000))

    // ---- bolsillos ----
    @Test fun bolsillosEnUnaLinea() = assertEquals("Efect 45k · Nequi 136,7k · BBVA 61,2k", textoBolsillos(Bolsillos(45000, 136700, 61200)))
    @Test fun sinBolsillosPideCuadrar() = assertEquals("Cuadra tu plata en Aria", textoBolsillos(null))
}
