package co.aria.widget

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.InputStream
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import kotlin.concurrent.thread

private fun b(vararg x: Int) = ByteArray(x.size) { x[it].toByte() }
private val INI = b(0, 0, 0, 1)
/** Los ajustes de verdad de dos tamaños: 1280×720 y 640×360. */
private val SPS = b(0x27, 0x4d, 0xe0, 0x28, 0x8d, 0x68, 0x05, 0x00, 0x5b, 0xa1, 0, 0)
private val SPS_CHICO = b(0x27, 0x4d, 0xe0, 0x28, 0x8d, 0x68, 0x0a, 0x02, 0xff, 0x96, 0x10, 0)
private val PPS = b(0x28, 0xee, 0x03, 0x12, 0x48)
private fun pieza(tipo: Int, n: Int) = ByteArray(n) { if (it == 0) tipo.toByte() else ((it * 7 + tipo) % 200 + 20).toByte() }
private val ENTERO = pieza(0x25, 2_500); private val CAMBIO = pieza(0x21, 300)

private class Paquetes(var n: Int = 65_534) {
    fun uno(t: Long, d: ByteArray, fin: Boolean = true) = byteArrayOf(0x80.toByte(), (96 or (if (fin) 128 else 0)).toByte(), (n shr 8).toByte(), n.toByte(), (t shr 24).toByte(), (t shr 16).toByte(), (t shr 8).toByte(), t.toByte(), 1, 2, 3, 4).also { n = (n + 1) and 0xffff } + d
    /** Una pieza grande, repartida como lo hacen las cámaras. */
    fun varios(t: Long, d: ByteArray, max: Int = 1_000): List<ByteArray> {
        val va = d.drop(1).chunked(max).map { it.toByteArray() }; val c = d[0].toInt()
        return va.mapIndexed { i, x -> uno(t, byteArrayOf(((c and 0xe0) or 28).toByte(), ((c and 31) or (if (i == 0) 128 else 0) or (if (i == va.size - 1) 64 else 0)).toByte()) + x, i == va.size - 1) }
    }
}

/** Una cámara de red de mentira: da el video por RTSP y obedece por ONVIF. */
private class RedFalsa(val clave: String = "", val basica: Boolean = false, val motor: Boolean = true, val dura: Long = 200, val sdp: String = SDP, val paquetes: List<ByteArray>) : AutoCloseable {
    val pedidos = java.util.Collections.synchronizedList(mutableListOf<String>()); val ordenes = java.util.Collections.synchronizedList(mutableListOf<String>())
    private val s = ServerSocket(0); private val o = ServerSocket(0); val puerto = s.localPort; val onvif = o.localPort
    init { for ((x, f) in listOf<Pair<ServerSocket, (Socket) -> Unit>>(s to ::video, o to ::mando)) thread(isDaemon = true) { try { while (true) { val c = x.accept(); thread(isDaemon = true) { try { c.use(f) } catch (_: Exception) {} } } } catch (_: Exception) {} } }
    private fun leer(e: InputStream): String? { val t = StringBuilder(); while (!t.endsWith("\r\n\r\n")) { val c = e.read(); if (c < 0) return null; t.append(c.toChar()) }; val n = Regex("Content-Length: *(\\d+)").find(t)?.groupValues?.get(1)?.toInt() ?: 0; return t.toString() + String(e.readNBytes(n)) }
    private fun md5(t: String) = MessageDigest.getInstance("MD5").digest(t.toByteArray()).joinToString("") { "%02x".format(it) }
    private fun entra(p: String): Boolean {
        if (clave.isEmpty()) return true
        if (basica) return "Authorization: Basic " + java.util.Base64.getEncoder().encodeToString("admin:$clave".toByteArray()) in p
        val uri = Regex("uri=\"([^\"]+)\"").find(p)?.groupValues?.get(1) ?: return false
        return "response=\"${md5(md5("admin:casa:$clave") + ":n1:" + md5(p.substringBefore(' ') + ":" + uri))}\"" in p
    }
    private fun video(c: Socket) {
        val e = c.getInputStream(); val sale = c.getOutputStream()
        while (true) {
            val p = leer(e) ?: return; pedidos += p; val q = "CSeq: " + Regex("CSeq: *(\\d+)").find(p)!!.groupValues[1] + "\r\n"
            val r = when {
                !entra(p) -> "RTSP/1.0 401 Unauthorized\r\n${q}WWW-Authenticate: ${if (basica) "Basic realm=\"casa\"" else "Digest realm=\"casa\", nonce=\"n1\""}\r\n\r\n"
                p.startsWith("DESCRIBE") -> "RTSP/1.0 200 OK\r\n${q}Content-Base: rtsp://127.0.0.1:$puerto/live/ch00_0/\r\nContent-Length: ${sdp.length}\r\n\r\n$sdp"
                p.startsWith("SETUP") -> "RTSP/1.0 200 OK\r\n${q}Session: 77;timeout=2\r\nTransport: RTP/AVP/TCP;interleaved=0-1\r\n\r\n"
                else -> "RTSP/1.0 200 OK\r\n${q}Session: 77\r\n\r\n"
            }
            synchronized(sale) { sale.write(r.toByteArray()); sale.flush() }
            if (p.startsWith("PLAY")) thread(isDaemon = true) {
                try {
                    paquetes.forEachIndexed { i, x -> synchronized(sale) { if (i == 1) sale.write(b(0x24, 1, 0, 4, 9, 9, 9, 9)); sale.write(b(0x24, 0, x.size shr 8, x.size and 255)); sale.write(x); sale.flush() } }
                    Thread.sleep(dura); c.close()
                } catch (_: Exception) {}
            }
        }
    }
    private fun mando(c: Socket) {
        val p = leer(c.getInputStream()) ?: return
        val r = when {
            "GetCapabilities" in p -> "<tt:Media><tt:XAddr>http://10.0.0.9:80/onvif/media</tt:XAddr></tt:Media>" + if (motor) "<tt:PTZ><tt:XAddr>http://10.0.0.9:80/onvif/mueve</tt:XAddr></tt:PTZ>" else ""
            "GetProfiles" in p -> "<trt:Profiles token=\"P1\" fixed=\"true\">" + (if (motor) "<tt:PTZConfiguration token=\"Z\"/>" else "") + "</trt:Profiles>"
            else -> { ordenes += (if ("ContinuousMove" in p) Regex("x=\"([^\"]+)\" y=\"([^\"]+)\"").find(p)!!.let { it.groupValues[1] + " " + it.groupValues[2] } else if ("<Stop" in p) "quieta" else "?") + (if (p.startsWith("POST /onvif/mueve ") && ">P1<" in p) "" else " mal"); "" }
        }
        c.getOutputStream().apply { write("HTTP/1.1 200 OK\r\nContent-Length: ${r.length}\r\n\r\n$r".toByteArray()); flush() }
    }
    override fun close() { s.close(); o.close() }
    companion object { val SDP = "v=0\r\na=control:*\r\nm=audio 0 RTP/AVP 8\r\na=control:track2\r\nm=video 0 RTP/AVP 96\r\na=rtpmap:96 H264/90000\r\na=control:track1\r\n" }
}

class CamaraRedTest {
    private val conAjustes = SPS + INI + PPS + INI + ENTERO
    /** Como manda los cuadros la cámara de la sala: los ajustes sueltos y otra vez, junto con la imagen, con la etiqueta de los ajustes. */
    private fun comoLaSala(p: Paquetes = Paquetes()) = listOf(p.uno(9_000, SPS), p.uno(9_000, PPS)) + p.varios(9_000, conAjustes) + p.uno(13_500, CAMBIO) + p.varios(18_000, pieza(0x21, 1_800))
    private fun ver(c: RedFalsa, clave: String = "", alta: Boolean = true): Pair<Video?, List<Cuadro>> {
        val l = mutableListOf<Cuadro>(); var v: Video? = null
        try { CamaraRed("127.0.0.1", clave, puerto = c.puerto, onvif = c.onvif).ver(alta, { v = it }) { l += it; true } } catch (e: CamaraError) { if (l.isEmpty()) throw e }
        return v to l
    }
    private fun armar(ps: List<ByteArray>, h265: Boolean = false) = Rtp(h265).let { r -> ps.flatMap { r.meter(it) } }

    @Test fun `entrega el video de la sala listo para abrir`() = RedFalsa(paquetes = comoLaSala()).use { c ->
        val (v, l) = ver(c)
        assertEquals(1280 to 720, v!!.ancho to v.alto); assertTrue(v.mueve); assertEquals("no recuerda posiciones", 0, v.puestos)
        assertEquals(listOf(true, false, false), l.map { it.entero }); assertEquals(listOf(0L, 50L, 100L), l.map { it.ms - l[0].ms })
        assertArrayEquals(INI + SPS + INI + PPS + INI + conAjustes, l[0].datos); assertArrayEquals(INI + CAMBIO, l[1].datos); assertArrayEquals(INI + pieza(0x21, 1_800), l[2].datos)
    }
    @Test fun `pide el video grande o el pequeño, y lo suelta al terminar`() {
        for ((alta, r) in listOf(true to "/live/ch00_0", false to "/live/ch00_1")) RedFalsa(paquetes = comoLaSala()).use { c ->
            var n = 0; CamaraRed("127.0.0.1", "", puerto = c.puerto, onvif = c.onvif).ver(alta, {}) { ++n < 2 }
            assertEquals(2, n); assertTrue(c.pedidos[0], c.pedidos[0].startsWith("DESCRIBE rtsp://127.0.0.1:${c.puerto}$r "))
            Thread.sleep(150); assertTrue(c.pedidos.last(), c.pedidos.last().startsWith("TEARDOWN"))
            assertTrue("solo el video", c.pedidos.filter { it.startsWith("SETUP") }.let { it.size == 1 && "/track1 " in it[0] })
        }
    }
    @Test fun `las piezas normales también se arman`() {
        val p = Paquetes(); val junta = byteArrayOf(24) + listOf(SPS, PPS).fold(ByteArray(0)) { a, x -> a + b(x.size shr 8, x.size) + x }
        val l = armar(listOf(p.uno(900, junta, false)) + p.varios(900, ENTERO) + p.uno(1_800, CAMBIO, false) + p.uno(1_800, CAMBIO))
        assertEquals(2, l.size); assertTrue(l[0].entero); assertArrayEquals(INI + SPS + INI + PPS + INI + ENTERO, l[0].datos); assertArrayEquals("dos pedazos del mismo cuadro", INI + CAMBIO + INI + CAMBIO, l[1].datos)
    }
    @Test fun `si la cámara no marca el final, lo nota por la hora`() {
        val p = Paquetes(); val l = armar(listOf(p.uno(900, SPS, false), p.uno(900, pieza(0x25, 40), false), p.uno(1_800, CAMBIO, false), p.uno(2_700, CAMBIO, false)))
        assertEquals(listOf(true, false), l.map { it.entero })
    }
    @Test fun `empieza en un cuadro entero, y si se pierde un pedazo espera al siguiente`() {
        val p = Paquetes(); val antes = p.uno(900, CAMBIO); val e1 = p.varios(1_800, ENTERO); val roto = p.varios(2_700, pieza(0x21, 2_500)).filterIndexed { i, _ -> i != 1 }; val sigue = p.uno(3_600, CAMBIO); val e2 = p.varios(4_500, ENTERO)
        assertEquals(listOf(true, true), armar(listOf(antes) + e1 + roto + sigue + e2).map { it.entero })
    }
    @Test fun `la hora no se devuelve cuando el contador da la vuelta`() {
        val p = Paquetes(); val l = armar(p.varios(0xffff_fe00, ENTERO) + p.uno(0xffff_fe00 + 4_500 and 0xffff_ffffL, CAMBIO)); assertEquals(50, l[1].ms - l[0].ms)
    }
    @Test fun `también arma H265`() {
        val p = Paquetes(); val vps = b(0x40, 1, 5, 6); val e = b(0x26, 1) + ByteArray(900) { 7 }; val uno = p.uno(900, vps, false)
        val va = e.drop(2).chunked(500); val fu = va.mapIndexed { i, x -> p.uno(900, b(49 shl 1, 1, 19 or (if (i == 0) 128 else 0) or (if (i == va.size - 1) 64 else 0)) + x.toByteArray(), i == va.size - 1) }
        val l = armar(listOf(uno) + fu + p.uno(1_800, b(0x02, 1, 9, 9)), true)
        assertEquals(listOf(true, false), l.map { it.entero }); assertTrue(l.all { it.h265 }); assertArrayEquals(INI + vps + INI + e, l[0].datos)
    }
    @Test fun `lee el tamaño de los ajustes`() { assertEquals(1280 to 720, tamano(SPS)); assertEquals(640 to 360, tamano(SPS_CHICO)); assertNull(tamano(b(0x27, 0x4d))) }
    @Test fun `con clave entra, y con la mala lo dice claro`() {
        for (basica in listOf(false, true)) RedFalsa("miClave9", basica, paquetes = comoLaSala()).use { c ->
            assertEquals(3, ver(c, "miClave9").second.size)
            try { ver(c, "mala"); fail("entró") } catch (e: CamaraError) { assertEquals("La clave de la cámara no es esa.", e.message); assertTrue(e.clave) }
            try { ver(c, ""); fail("entró") } catch (e: CamaraError) { assertEquals("Esa cámara pide clave.", e.message); assertTrue(e.clave) }
            if (!basica) assertFalse("la clave no viaja a la vista", c.pedidos.any { "miClave9" in it })
        }
    }
    @Test fun `mientras se oprime da pasos seguidos, y después para`() = RedFalsa(dura = 1_900, paquetes = comoLaSala()).use { c ->
        val cam = CamaraRed("127.0.0.1", "", puerto = c.puerto, onvif = c.onvif); var n = 0
        try { cam.ver(true, {}) { if (n++ == 0) thread { repeat(3) { cam.mover(Lado.DERECHA); Thread.sleep(300) }; cam.quieta() }; true } } catch (_: CamaraError) {}
        val pasos = c.ordenes.count { it == "0.5 0.0" }; assertTrue("dio $pasos: ${c.ordenes}", pasos in 2..4); assertEquals("quieta", c.ordenes.last()); assertEquals(pasos + 1, c.ordenes.size)
    }
    @Test fun `un toque corto da un solo paso`() = RedFalsa(dura = 900, paquetes = comoLaSala()).use { c ->
        val cam = CamaraRed("127.0.0.1", "", puerto = c.puerto, onvif = c.onvif); var n = 0
        try { cam.ver(true, {}) { if (n++ == 0) { cam.mover(Lado.ARRIBA); thread { Thread.sleep(20); cam.quieta() } }; true } } catch (_: CamaraError) {}
        assertEquals(listOf("0.0 0.5", "quieta"), c.ordenes.toList())
    }
    @Test fun `si quien la mueve se queda sin internet, se frena sola`() = RedFalsa(dura = 1_600, paquetes = comoLaSala()).use { c ->
        val cam = CamaraRed("127.0.0.1", "", puerto = c.puerto, onvif = c.onvif); var n = 0
        try { cam.ver(true, {}) { if (n++ == 0) cam.mover(Lado.IZQUIERDA); true } } catch (_: CamaraError) {}
        assertTrue(c.ordenes.count { it == "-0.5 0.0" } in 1..3); assertEquals("quieta", c.ordenes.last())
    }
    @Test fun `sin motor igual se ve, y sin ONVIF también`() {
        RedFalsa(motor = false, paquetes = comoLaSala()).use { assertFalse(ver(it).first!!.mueve) }
        RedFalsa(paquetes = comoLaSala()).use { c -> val nadie = ServerSocket(0).use { it.localPort }; var v: Video? = null; CamaraRed("127.0.0.1", "", puerto = c.puerto, onvif = nadie).ver(true, { v = it }) { false }; assertFalse(v!!.mueve) }
    }
    @Test fun `avisa que sigue mirando para que la cámara no corte`() = RedFalsa(dura = 1_700, paquetes = comoLaSala()).use { c -> ver(c); assertTrue(c.pedidos.toString(), c.pedidos.any { it.startsWith("GET_PARAMETER") && "Session: 77\r\n" in it }) }
    @Test fun `si no tiene prendido el video en red, dice qué hacer`() {
        val nadie = ServerSocket(0).use { it.localPort }
        try { CamaraRed("127.0.0.1", "", puerto = nadie, onvif = nadie).ver(true, {}) { true }; fail() } catch (e: CamaraError) { assertEquals("La cámara no da el video. Préndele ONVIF en V380 Pro.", e.message); assertFalse(e.clave) }
    }
    @Test fun `sabe cuál lector le toca a cada cámara`() {
        val vieja = leerCamara("NVDEVRESULT^200^aa:bb:cc:00:11:22^192.168.1.50^255.255.255.0^192.168.1.1^5040^5050^5051^8800^7050^5040^12345678^0^1001")!!
        val nueva = leerCamara("NVDEVRESULT^300^aa:bb:cc:00:11:22^192.168.1.51^255.255.255.0^192.168.1.1^0^0^0^0^0^0^23456789^0^1^2^34567890^0")!!
        assertEquals(Encontrada("192.168.1.51", 23456789, red = true), nueva); assertFalse(vieja.red)
        assertTrue(lector(vieja, "x") is Camara); assertTrue(lector(nueva, "") is CamaraRed)
    }
}
