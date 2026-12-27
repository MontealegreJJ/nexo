package co.aria.widget

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.assertFalse
import org.junit.Test

class PrenderTest {
    @Test fun armaLaSenal() {
        val b = senalPrender("0a:1B:2c:3d:4e:FF")!!
        assertEquals(102, b.size); assertEquals(List(6) { 0xFF.toByte() }, b.take(6))
        for (i in 1..16) assertEquals(listOf(0x0a, 0x1b, 0x2c, 0x3d, 0x4e, 0xff).map { it.toByte() }, b.slice(i * 6 until i * 6 + 6))
    }
    @Test fun direccionMala() { for (m in listOf("", "0a:1b", "zz:1b:2c:3d:4e:ff", "0a:1b:2c:3d:4e:ff:00")) assertNull(senalPrender(m)) }
    @Test fun esperaMasSiSigueFallando() { assertEquals(listOf(5_000L, 10_000L, 20_000L, 120_000L, 120_000L), listOf(1, 2, 3, 6, 50).map(::pausa)) }
    @Test fun leeLaOrden() {
        assertEquals("0a:1b:2c:3d:4e:ff", leerPrender(JSONObject("""{"acciones":[{"tipo":"prender_pc","mac":"0a:1b:2c:3d:4e:ff"}]}""")))
        assertNull(leerPrender(JSONObject("""{"acciones":[{"tipo":"abrir_app","app":"x"}]}""")))
    }
    @Test fun leeEscuchar() {
        assertTrue(pideEscuchar(JSONObject("""{"id":4,"acciones":[{"tipo":"escuchar"}]}""")))
        for (t in listOf("""{"id":0}""", """{"acciones":[{"tipo":"prender_pc","mac":"x"}]}""")) assertFalse(pideEscuchar(JSONObject(t)))
    }
}
