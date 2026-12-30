package co.aria.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CuelloTest {
    private fun listo() = Cuello(10, 5, 90, 40)
    private fun Cuello.dar(l: Lado, n: Int) = repeat(n) { paso(l) }

    @Test fun `cuenta los pasos hacia cada lado`() { val c = listo(); c.dar(Lado.DERECHA, 20); c.dar(Lado.ARRIBA, 3); c.dar(Lado.IZQUIERDA, 5); c.dar(Lado.ABAJO, 1); assertEquals(25 to 7, c.x to c.y) }
    @Test fun `en las puntas la cámara ya no gira, así que no sigue contando`() { val c = listo(); c.dar(Lado.IZQUIERDA, 50); assertEquals(0, c.x); c.dar(Lado.DERECHA, 200); assertEquals(90, c.x); c.dar(Lado.ARRIBA, 200); assertEquals(40, c.y) }
    @Test fun `sabe por dónde ir a una posición guardada`() {
        assertEquals(listOf(Tramo(Lado.DERECHA, 30), Tramo(Lado.ABAJO, 3)), listo().ruta(Lugarcito(40, 2)))
        assertEquals(listOf(Tramo(Lado.IZQUIERDA, 10), Tramo(Lado.ARRIBA, 5)), listo().ruta(Lugarcito(0, 10)))
        assertTrue(listo().ruta(Lugarcito(10, 5)).isEmpty())
    }
    @Test fun `sin haberla girado de punta a punta no sabe dónde está`() { val c = Cuello(); assertFalse(c.sabe); c.dar(Lado.DERECHA, 5); assertNull(c.x); assertNull(c.aqui()) }
    @Test fun `al calibrar queda sabiendo el largo y dónde quedó`() {
        val c = Cuello(); c.dar(Lado.IZQUIERDA, 130); c.enTope(Lado.IZQUIERDA, 0); c.dar(Lado.DERECHA, 104); c.enTope(Lado.DERECHA, 92)
        c.dar(Lado.ABAJO, 80); c.enTope(Lado.ABAJO, 0); c.dar(Lado.ARRIBA, 55); c.enTope(Lado.ARRIBA, 41)
        assertTrue(c.sabe); assertEquals(Lugarcito(92, 41), c.aqui()); assertEquals(92 to 41, c.maxX to c.maxY)
    }
    @Test fun `se guarda y se recupera`() { val c = listo(); c.dar(Lado.DERECHA, 2); val d = Cuello.de(c.texto()); assertEquals(c.aqui(), d.aqui()); assertEquals(90, d.maxX); assertFalse(Cuello.de("x").sabe); assertFalse(Cuello.de(null).sabe) }

    // Tamaños de los cuadros mientras gira y cuando ya llegó, como los que se midieron con la cámara de Juan
    private fun Quietud.mete(kbps: Int, segundos: Double) = repeat((segundos * 19).toInt()) { cuadro(kbps * 1000 / 8 / 19) }
    @Test fun `se da cuenta de que llegó a la punta`() {
        val q = Quietud(); for (k in listOf(1238, 1130, 692, 412)) { q.mete(k, 2.0); assertFalse("$k", q.paro()) }
        q.mete(93, 0.5); assertFalse("todavía es muy pronto", q.paro()); q.mete(60, 1.2); assertTrue(q.paro())
    }
    @Test fun `recién empezando no dice que paró`() { val q = Quietud(); q.mete(45, 0.4); assertFalse(q.paro()) }
    @Test fun `si ya estaba en la punta también se da cuenta`() { val q = Quietud(); q.mete(45, 4.0); assertTrue(q.paro()) }
}
