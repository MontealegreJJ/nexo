package co.aria.widget

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AbrirTest {
    private val apps = listOf("YouTube Music", "YouTube", "WhatsApp", "Cámara", "Google Maps", "TikTok", "Spotify", "Aria", "Aria Widget", "Mercado Libre: Compras")
    @Test fun eligeLaQuePidio() {
        assertEquals("YouTube", elegirApp("youtube", apps)); assertEquals("YouTube", elegirApp("you tube", apps)); assertEquals("YouTube Music", elegirApp("youtube music", apps))
        assertEquals("Cámara", elegirApp("camara", apps)); assertEquals("Google Maps", elegirApp("mapas", apps)); assertEquals("TikTok", elegirApp("Tik Tok", apps))
        assertEquals("Mercado Libre: Compras", elegirApp("mercado libre", apps)); assertEquals("Aria", elegirApp("aria", apps))
    }
    @Test fun noInventa() { assertNull(elegirApp("netflix", apps)); assertNull(elegirApp("", apps)); assertNull(elegirApp("x", apps)) }
    @Test fun leeElPedido() {
        assertEquals(Pedido("YouTube", null), leerPedido(JSONObject("""{"acciones":[{"titulo":"Gasto","detalle":"x"},{"tipo":"abrir_app","app":"YouTube"}]}""")))
        assertEquals(Pedido("youtube", "a & b"), leerPedido(JSONObject("""{"acciones":[{"tipo":"abrir_app","app":"youtube","buscar":"a & b"}]}""")))
        assertNull(leerPedido(JSONObject("""{"acciones":[{"titulo":"Gasto"}]}"""))); assertNull(leerPedido(null))
    }
    @Test fun buscaDentroDeLaApp() { assertEquals("https://www.youtube.com/results?search_query=a%20%26%20b", direccionBuscar("YouTube", "a & b")) }
}
