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
    @Test fun `en la punta de donde cuenta no sigue contando`() { val c = listo(); c.dar(Lado.IZQUIERDA, 50); c.dar(Lado.ABAJO, 50); assertEquals(Lugarcito(0, 0), c.aqui()) }
    @Test fun `del otro lado el largo no se sabe exacto, así que cuenta un poco más y la próxima vez vuelve a la punta`() {
        val c = listo(); c.dar(Lado.DERECHA, 80); assertEquals(90, c.x); assertEquals(1, c.ruta(Lugarcito(80, 5)).size)
        c.dar(Lado.DERECHA, 200); assertEquals("pero no sin fin", 115, c.x); assertEquals(Tramo(Lado.IZQUIERDA, 123), c.ruta(Lugarcito(80, 5)).first())
    }
    @Test fun `sabe por dónde ir a una posición guardada`() {
        assertEquals(listOf(Tramo(Lado.DERECHA, 30), Tramo(Lado.ABAJO, 3)), listo().ruta(Lugarcito(40, 2)))
        assertEquals(listOf(Tramo(Lado.IZQUIERDA, 10), Tramo(Lado.ARRIBA, 5)), listo().ruta(Lugarcito(0, 10)))
        assertTrue(listo().ruta(Lugarcito(10, 5)).isEmpty())
    }
    @Test fun `cada arranque mete un errorcito, así que cada tantos vuelve a contar, siempre desde la misma punta`() {
        val c = listo(); repeat(7) { c.arranco() }; assertEquals("todavía va directo", listOf(Tramo(Lado.DERECHA, 30)), c.ruta(Lugarcito(40, 5)))
        c.arranco(); val r = c.ruta(Lugarcito(70, 32))
        assertEquals(listOf(Tramo(Lado.IZQUIERDA, 18), Tramo(Lado.DERECHA, 70), Tramo(Lado.ABAJO, 13), Tramo(Lado.ARRIBA, 32)), r)
        for (t in r) c.dar(t.lado, t.pasos); assertEquals(Lugarcito(70, 32), c.aqui()); assertEquals(listOf(Tramo(Lado.IZQUIERDA, 1)), c.ruta(Lugarcito(69, 32)))
    }
    @Test fun `si la posición queda en la punta no sobra ningún tramo`() { val c = listo(); repeat(8) { c.arranco() }; assertEquals(listOf(Tramo(Lado.IZQUIERDA, 18), Tramo(Lado.ABAJO, 13), Tramo(Lado.ARRIBA, 3)), c.ruta(Lugarcito(0, 3))) }
    @Test fun `sin haberla girado de punta a punta no sabe dónde está`() { val c = Cuello(); assertFalse(c.sabe); c.dar(Lado.DERECHA, 5); assertNull(c.x); assertNull(c.aqui()) }
    @Test fun `al calibrar queda sabiendo el largo, y termina en la punta de donde cuenta`() {
        val c = Cuello(); for (t in Cuello.CALIBRAR) { c.dar(t.lado, if (t.hastaTope) 60 else t.pasos); if (t.hastaTope) c.enTope(t.lado, if (t.lado.gira != 1000) 92 else 41) }
        assertTrue(c.sabe); assertEquals(Lugarcito(0, 0), c.aqui()); assertEquals(92 to 41, c.maxX to c.maxY)
        assertEquals("empuja un poco más, por si creyó llegar antes de tiempo", listOf(Lado.IZQUIERDA, Lado.ABAJO), Cuello.CALIBRAR.filter { !it.hastaTope }.map { it.lado })
    }
    @Test fun `se guarda y se recupera`() { val c = listo(); c.dar(Lado.DERECHA, 2); val d = Cuello.de(c.texto()); assertEquals(c.aqui(), d.aqui()); assertEquals(90, d.maxX); assertEquals("tras reiniciar recorre todo el lado, por si la cuenta venía muy corrida", listOf(Tramo(Lado.IZQUIERDA, 115), Tramo(Lado.DERECHA, 20)), d.ruta(Lugarcito(20, 9)).take(2)); d.arranco(); assertEquals("solo la primera vez", 2, d.ruta(Lugarcito(20, 9)).size); assertFalse(Cuello.de("x").sabe); assertFalse(Cuello.de(null).sabe) }

    // Tamaños de los cuadros mientras gira y cuando ya llegó, como los de una cámara de verdad
    private fun Quietud.mete(kbps: Int, segundos: Double) = repeat((segundos * 19).toInt()) { cuadro(kbps * 1000 / 8 / 19) }
    @Test fun `se da cuenta de que llegó a la punta`() {
        val q = Quietud(); for (k in listOf(1238, 1130, 692, 412)) { q.mete(k, 2.0); assertFalse("$k", q.paro()) }
        q.mete(93, 0.5); assertFalse("todavía es muy pronto", q.paro()); q.mete(60, 1.2); assertTrue(q.paro())
    }
    @Test fun `recién empezando no dice que paró`() { val q = Quietud(); q.mete(45, 0.4); assertFalse(q.paro()) }
    @Test fun `si ya estaba en la punta también se da cuenta`() { val q = Quietud(); q.mete(45, 4.0); assertTrue(q.paro()) }
}
