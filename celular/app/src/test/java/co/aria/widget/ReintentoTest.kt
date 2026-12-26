package co.aria.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReintentoTest {
    private val min = 60_000L

    @Test fun `la primera vez que le niegan el micrófono lo pide de una`() = assertTrue(Reintento().toca(0))

    @Test fun `no lo pide a cada rato`() {
        val r = Reintento()
        r.toca(0)
        assertFalse(r.toca(1_500))
        assertFalse(r.toca(min - 1))
        assertTrue(r.toca(min))
    }

    @Test fun `si sigue sin darse espera cada vez más, hasta 10 minutos`() {
        val r = Reintento(); var t = 0L; val esperas = mutableListOf<Long>()
        r.toca(0)
        repeat(6) { val desde = t; while (!r.toca(t)) t += 1_000; esperas += (t - desde) / min }
        assertEquals(listOf(1L, 2L, 4L, 8L, 10L, 10L), esperas)
    }

    @Test fun `cuando vuelve a oír, la próxima falla se atiende de una`() {
        val r = Reintento()
        r.toca(0); r.toca(min)
        r.bien()
        assertTrue(r.toca(min + 1_500))
    }
}
