package co.aria.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LugarTest {
    @Test fun sePegaAlBordeMasCercano() { assertEquals(0, alBorde(100, 180, 1080)); assertEquals(900, alBorde(700, 180, 1080)); assertEquals(900, alBorde(5000, 180, 1080)); assertEquals(0, alBorde(-50, 180, 1080)) }
    @Test fun soloSeQuitaAbajo() { assertTrue(enQuitar(2300f, 2340, 300)); assertFalse(enQuitar(1500f, 2340, 300)) }
    @Test fun leeElColorOUsaElDeSiempre() {
        assertEquals(0xFFB98CFF.toInt(), leerColor("#b98cff", 1))
        for (malo in listOf(null, "", "morado", "#fff", "#b98cff0", "rgb(1,2,3)")) assertEquals(7, leerColor(malo, 7))
    }
}
