package co.aria.widget

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.json.JSONObject

class PuenteTest {
    private fun cuadro(n: Int, entero: Boolean = true, h265: Boolean = false) = Cuadro(ByteArray(n) { (it % 251).toByte() }, entero, 5_000_000_123, h265)

    @Test fun `un cuadro grande se parte y se puede volver a armar`() {
        val q = cuadro(130_000); val t = trozos(q, 60_000)
        assertEquals(3, t.size); assertTrue(t.all { it.size <= 60_000 })
        assertArrayEquals(q.datos, t.map { it.copyOfRange(5, it.size) }.reduce { a, b -> a + b })
        assertEquals(listOf(1, 1, 5), t.map { it[0].toInt() }) // 1 = entero, 4 = último pedazo
    }
    @Test fun `lleva la hora de la cámara y qué clase de video es`() {
        val t = trozos(cuadro(10, entero = false, h265 = true)).single()
        assertEquals(2 or 4, t[0].toInt())
        val ms = (1..4).fold(0L) { a, i -> (a shl 8) or (t[i].toLong() and 0xff) }
        assertEquals(5_000_000_123 and 0xffffffff, ms)
    }
    @Test fun `entiende lo que pide la app`() {
        leerPide("""{"ver":"Sala","alta":false}""")!!.let { assertEquals("Sala", it.ver); assertEquals(false, it.alta) }
        assertTrue(leerPide("""{"ver":"Sala"}""")!!.alta)
        assertEquals(Lado.IZQUIERDA, leerPide("""{"mover":"izquierda"}""")!!.mover)
        assertTrue(leerPide("""{"quieta":true}""")!!.quieta)
    }
    @Test fun `entiende lo de las posiciones`() {
        assertEquals(0, leerPide("""{"ir":0}""")!!.ir); assertEquals(3, leerPide("""{"guardar":3}""")!!.guardar); assertNull(leerPide("""{"mover":"arriba"}""")!!.ir)
        leerPide("""{"llamar":2,"nombre":" La cama "}""")!!.let { assertEquals(2, it.llamar); assertEquals("La cama", it.nombre) }
        assertNull("un número que no es", leerPide("""{"ir":-4}""")!!.ir)
    }
    @Test fun `un nombre queda en un solo puesto`() {
        val xs = listOf("Puerta", "", "Silla")
        assertEquals(listOf("Puerta", "Cama", "Silla"), ponerNombre(xs, 1, "Cama")); assertEquals(listOf("", "puerta", "Silla"), ponerNombre(xs, 1, "puerta"))
        assertEquals(listOf("", "", "Silla"), ponerNombre(xs, 0, "")); assertEquals(xs, ponerNombre(xs, 9, "x"))
    }
    @Test fun `lo que no entiende no daña nada`() { assertNull(leerPide("hola")); assertNull(leerPide("""{"mover":"atrás"}""")!!.mover); assertNull(leerPide("{}")!!.ver) }
    @Test fun `reconoce la orden de abrir la cámara`() {
        assertEquals("v=0", leerOferta(JSONObject("""{"acciones":[{"tipo":"camara","oferta":"v=0"}]}""")))
        assertNull(leerOferta(JSONObject("""{"acciones":[{"tipo":"abrir_app","app":"x"}]}"""))); assertNull(leerOferta(null))
    }
    @Test fun `si el internet no alcanza, salta cuadros y retoma en uno entero`() {
        val f = Freno(100)
        assertTrue(f.pasa(true, 0)); assertTrue(f.pasa(false, 50))
        assertEquals(false, f.pasa(false, 200)); assertEquals("los que siguen no sirven sin el que faltó", false, f.pasa(false, 0))
        assertTrue(f.pasa(true, 0)); assertTrue(f.pasa(false, 0))
    }
}
