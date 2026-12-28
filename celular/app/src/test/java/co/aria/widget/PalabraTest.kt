package co.aria.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class PalabraTest {
    private fun json(vararg p: Pair<String, Double>) = p.joinToString(",", """{"result":[""", """],"text":""}""") { """{"conf":${it.second},"word":"${it.first}"}""" }

    @Test fun `la frase vale lo que valga su palabra menos segura`() = assertEquals(0.7, seguridad(json("hola" to 0.9, "aria" to 0.7)), 1e-9)
    @Test fun `también vale cuando suena área, pero solo después de hola`() {
        assertEquals(0.8, seguridad(json("hola" to 0.9, "área" to 0.8)), 1e-9)
        assertEquals(0.0, seguridad(json("la" to 1.0, "área" to 1.0)), 1e-9)
        assertEquals(0.0, seguridad(json("hola" to 1.0, "maría" to 1.0)), 1e-9)
    }
    @Test fun `las dos palabras tienen que ir seguidas`() = assertEquals(0.0, seguridad(json("hola" to 1.0, "una" to 1.0, "aria" to 1.0)), 1e-9)
    @Test fun `sin palabras o con algo raro no hay frase`() { assertEquals(0.0, seguridad("""{"text":""}"""), 1e-9); assertEquals(0.0, seguridad("nada"), 1e-9) }

    @Test fun `la segunda opinión acepta las formas en que escribe Aria`() = listOf("hola haría", "hola área", "hola", "hola a día", "bueno hola años").forEach { assertTrue(it, saluda(it)) }
    @Test fun `y no se confunde con frases que terminan parecido`() =
        listOf("del celular y", "hablar con la función de haría", "olvida vida", "pero igual a igual haría", "", "hola qué más cómo vas").forEach { assertFalse(it, saluda(it)) }

    private fun ruido(n: Int, r: Random) = ShortArray(800) { (r.nextInt(-n, n + 1)).toShort() }

    @Test fun `con puro ruido parejo no trabaja`() {
        val c = Compuerta(); val r = Random(1)
        repeat(20) { c.paso(ruido(100, r)) }
        assertEquals(0, (1..1200).sumOf { c.paso(ruido(100, r)).size })
    }
    @Test fun `al hablar se abre con el medio segundo de antes y se cierra después`() {
        val c = Compuerta(); val r = Random(2)
        repeat(100) { c.paso(ruido(100, r)) }
        assertEquals(11, c.paso(ruido(900, r)).size)
        assertTrue(c.abierta)
        repeat(30) { c.paso(ruido(100, r)) }
        assertFalse(c.abierta)
    }
}
