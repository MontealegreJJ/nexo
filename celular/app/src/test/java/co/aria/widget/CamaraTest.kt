package co.aria.widget

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.DataInputStream
import java.net.ServerSocket
import java.nio.ByteBuffer
import java.nio.ByteOrder
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec
import kotlin.concurrent.thread

/** Una cámara V380 de mentira: revisa el ID, el usuario y la clave, y manda video inventado, cortado y cifrado. */
private class CamaraFalsa(val clave: String, val cifra: Boolean = true, val respuesta: Int = 24, val usuario: String = "12345678", val control: Boolean = true, val mueve: Int = 1, val dura: Long = 300, val cuadros: List<Pair<Int, ByteArray>>) : AutoCloseable {
    val id = 12345678; val permiso = 0x11223344
    val ordenes = java.util.Collections.synchronizedList(mutableListOf<List<Int>>()); @Volatile var latidos = 0
        val horas: MutableList<Long> = java.util.Collections.synchronizedList(mutableListOf<Long>()) // cuándo llegó cada orden
    private val s = ServerSocket(0); val puerto = s.localPort
    init { thread(isDaemon = true) { try { while (true) { val c = s.accept(); thread(isDaemon = true) { try { c.use { atender(DataInputStream(it.getInputStream()), it.getOutputStream()) } } catch (_: Exception) {} } } } catch (_: Exception) {} } }
    private fun aes(modo: Int, k: ByteArray, d: ByteArray) = Cipher.getInstance("AES/ECB/NoPadding").run { init(modo, SecretKeySpec(k, "AES")); doFinal(d) }
    private fun le(n: Int) = ByteBuffer.allocate(n).order(ByteOrder.LITTLE_ENDIAN)

    private fun atender(e: DataInputStream, o: java.io.OutputStream) {
        val cab = ByteArray(4).also { e.readFully(it) }
        when (ByteBuffer.wrap(cab).order(ByteOrder.LITTLE_ENDIAN).int) {
            1167 -> {
                val p = ByteArray(516).also { e.readFully(it) }.let { cab + it }; val b = ByteBuffer.wrap(p).order(ByteOrder.LITTLE_ENDIAN)
                val pw = String(aes(Cipher.DECRYPT_MODE, "macrovideo+*#!^@".toByteArray(), aes(Cipher.DECRYPT_MODE, p.copyOfRange(81, 97), p.copyOfRange(97, 145)))).trimEnd('\u0000')
                val r = when { b.getInt(13) != id -> 1018; String(p, 49, 31).trimEnd('\u0000') != usuario -> 1011; pw != clave -> 1012; else -> 1001 }
                o.write(le(256).apply { put(67, mueve.toByte()); putInt(0, 1168); putInt(4, r); put(12, (if (cifra) 31 else 30).toByte()); putInt(13, if (r == 1001) permiso else 0) }.array()); o.flush()
            }
            377 -> {
                val b = ByteBuffer.wrap(ByteArray(252).also { e.readFully(it) }).order(ByteOrder.LITTLE_ENDIAN)
                if (!control || b.getInt(0) != id || b.getInt(4) != permiso) return
                o.write(le(16).apply { putInt(0, 477); putInt(4, 1001) }.array()); o.flush()
                while (true) { val l = ByteArray(16).also { e.readFully(it) }; if (l[0] == 0xbc.toByte()) latidos++ }
            }
            301 -> {
                val p = ByteArray(252).also { e.readFully(it) }.let { cab + it }; val b = ByteBuffer.wrap(p).order(ByteOrder.LITTLE_ENDIAN)
                val bien = b.getInt(4) == id && b.getInt(14) == permiso
                o.write(le(respuesta).apply { putInt(0, 401); putInt(4, if (bien) 402 else -1); putShort(8, 20); putInt(10, 1280); putInt(14, 720) }.array()); o.flush()
                if (!bien) return
                e.readFully(ByteArray(256)); o.write(ByteArray(8)); o.flush()
                val k = le(16).putInt(permiso).put(byteArrayOf(0x5c, 0x79, 0x14, 0x2c, 0x46, 0x23, 0x81.toByte(), 0x61, 0xf0.toByte(), 0x0d, 0x80.toByte(), 0x82.toByte())).array()
                thread(isDaemon = true) { try { while (true) { val q = ByteArray(16).also { e.readFully(it) }; val x = ByteBuffer.wrap(q).order(ByteOrder.LITTLE_ENDIAN); if (q[0] == 0xaa.toByte()) horas += System.nanoTime(); if (q[0] == 0xaa.toByte()) ordenes += listOf(x.getShort(8).toInt(), x.getShort(10).toInt()) } } catch (_: Exception) {} }
                cuadros.forEachIndexed { i, (tipo, video) ->
                    val v = video.copyOf()
                    if (cifra) { var x = 0; while (x + 64 <= v.size) { aes(Cipher.ENCRYPT_MODE, k, v.copyOfRange(x, x + 64)).copyInto(v, x); x += 80 } }
                    val todo = le(16).apply { putLong(8, 1000L + i * 66) }.array() + v
                    val trozos = todo.toList().chunked(500).map { it.toByteArray() }
                    trozos.forEachIndexed { n, t ->
                        if (n == 1) { o.write(cabeza(0x16, 1, 0, 40)); o.write(ByteArray(40) { 0x7f }) } // sonido en la mitad del cuadro
                        o.write(cabeza(tipo, trozos.size, n, t.size)); o.write(t)
                    }
                    o.write(ByteArray(12).also { it[0] = 0x1f }) // la cámara avisa que sigue viva
                }
                o.flush(); Thread.sleep(dura)
            }
        }
    }
    private fun cabeza(tipo: Int, total: Int, va: Int, n: Int) = le(12).apply { put(0x7f); put(tipo.toByte()); put(0); putShort(total.toShort()); putShort(va.toShort()); putShort(n.toShort()) }.array()
    override fun close() = s.close()
}

class CamaraTest {
    private fun video(n: Int, semilla: Int) = byteArrayOf(0, 0, 0, 1) + ByteArray(n) { ((it * 7 + semilla) % 200 + 20).toByte() }
    private val clave1 = video(1700, 1); private val sigue = video(300, 2)
    private fun ver(c: CamaraFalsa, clave: String): Pair<Video, List<Cuadro>> {
        val l = mutableListOf<Cuadro>(); val cam = Camara("127.0.0.1", c.id, clave, c.puerto); lateinit var v: Video
        try { cam.ver(true, { v = it }) { l += it; true } } catch (e: CamaraError) { if (l.isEmpty()) throw e }
        return v to l
    }

    @Test fun `con la clave buena entrega el video igual a como salió de la cámara`() = CamaraFalsa("miClave9", cuadros = listOf(0 to clave1, 1 to sigue)).use { c ->
        val (v, l) = ver(c, "miClave9")
        assertEquals(1280, v.ancho); assertEquals(720, v.alto)
        assertEquals(2, l.size); assertArrayEquals(clave1, l[0].datos); assertArrayEquals(sigue, l[1].datos)
        assertTrue(l[0].entero); assertFalse(l[1].entero); assertEquals(66, l[1].ms - l[0].ms); assertFalse(l[0].h265)
    }
    @Test fun `una cámara que no cifra también se ve`() = CamaraFalsa("x", cifra = false, cuadros = listOf(0 to clave1)).use { assertArrayEquals(clave1, ver(it, "x").second[0].datos) }
    @Test fun `algunas contestan más largo y no se pierde el comienzo`() = CamaraFalsa("x", respuesta = 412, cuadros = listOf(0 to clave1)).use { assertArrayEquals(clave1, ver(it, "x").second[0].datos) }
    @Test fun `espera a un cuadro entero, porque los otros solo dicen qué cambió`() = CamaraFalsa("x", cuadros = listOf(1 to sigue, 0 to clave1)).use { val l = ver(it, "x").second; assertEquals(1, l.size); assertTrue(l[0].entero) }
    @Test fun `reconoce el video H265`() = CamaraFalsa("x", cuadros = listOf(0x28 to clave1, 0x29 to sigue)).use { val l = ver(it, "x").second; assertEquals(2, l.size); assertTrue(l.all { q -> q.h265 }); assertTrue(l[0].entero) }
    @Test fun `con la clave mala lo dice claro`() = CamaraFalsa("buena", cuadros = listOf(0 to clave1)).use {
        try { ver(it, "mala"); fail("entró") } catch (e: CamaraError) { assertEquals("La clave de la cámara no es esa.", e.message); assertTrue(e.clave) }
    }
    @Test fun `el usuario es el número de la cámara, y en las viejas es admin`() {
        for (u in listOf("12345678", "admin")) CamaraFalsa("x", usuario = u, cuadros = listOf(0 to clave1)).use { assertArrayEquals(u, clave1, ver(it, "x").second[0].datos) }
        CamaraFalsa("x", usuario = "otro", cuadros = listOf(0 to clave1)).use { try { ver(it, "x"); fail("entró") } catch (e: CamaraError) { assertEquals("La cámara no aceptó el usuario.", e.message) } }
        CamaraFalsa("buena", usuario = "admin", cuadros = listOf(0 to clave1)).use { try { ver(it, "mala"); fail("entró") } catch (e: CamaraError) { assertTrue(e.clave) } }
    }
    @Test fun `sabe si la cámara tiene motor`() = listOf(0 to false, 1 to true).forEach { (m, si) -> CamaraFalsa("x", mueve = m, cuadros = listOf(0 to clave1)).use { assertEquals(si, ver(it, "x").first.mueve) } }
    @Test fun `mientras se pide mover repite la orden, y al dejar de pedirlo la frena sola`() = CamaraFalsa("x", dura = 1_600, cuadros = listOf(0 to clave1)).use { c ->
        val cam = Camara("127.0.0.1", c.id, "x", c.puerto)
        try { cam.ver(true, {}) { cam.mover(Lado.DERECHA); true } } catch (_: CamaraError) {}
        val van = c.ordenes.toList(); val derecha = van.count { it == listOf(1002, 1000) }
        assertTrue("repitió $derecha", derecha in 4..9)
        assertEquals("al final frena", listOf(1000, 1000), van.last()); assertEquals("una sola vez", 1, van.count { it == listOf(1000, 1000) })
    }
    @Test fun `cada lado con su orden`() = assertEquals(listOf(1001 to 1000, 1002 to 1000, 1000 to 1003, 1000 to 1004), listOf(Lado.IZQUIERDA, Lado.DERECHA, Lado.ARRIBA, Lado.ABAJO).map { it.gira to it.sube })
    @Test fun `hace una ruta completa, en orden, y avisa al terminar`() = CamaraFalsa("x", dura = 2_600, cuadros = listOf(0 to clave1)).use { c ->
        val cuello = Cuello(10, 5, 90, 40); val cam = Camara("127.0.0.1", c.id, "x", c.puerto, cuello); var llego = false
        try { cam.ver(true, {}) { cam.seguir(cuello.ruta(Lugarcito(15, 2))) { llego = true }; true } } catch (_: CamaraError) {}
        assertTrue(llego); assertEquals(Lugarcito(15, 2), cuello.aqui())
        assertEquals(List(5) { listOf(1002, 1000) } + List(3) { listOf(1000, 1004) }, c.ordenes.filter { it != listOf(1000, 1000) }); assertEquals(listOf(1000, 1000), c.ordenes.last())
    }
    @Test fun `si alguien la mueve, deja la ruta`() = CamaraFalsa("x", dura = 1_500, cuadros = listOf(0 to clave1, 1 to sigue)).use { c ->
        val cuello = Cuello(10, 5, 90, 40); val cam = Camara("127.0.0.1", c.id, "x", c.puerto, cuello); var n = 0; var llego = false
        try { cam.ver(true, {}) { if (n++ == 0) { cam.seguir(cuello.ruta(Lugarcito(60, 5))) { llego = true }; Thread.sleep(300) } else cam.quieta(); true } } catch (_: CamaraError) {}
        assertFalse(llego); assertTrue(c.ordenes.size < 8)
    }
    @Test fun `un tramo largo dura lo justo, porque el motor va por tiempo y no espera`() = CamaraFalsa("x", dura = 4_000, cuadros = listOf(0 to clave1)).use { c ->
        val cam = Camara("127.0.0.1", c.id, "x", c.puerto, Cuello(0, 5, 90, 20))
        try { cam.ver(true, {}) { cam.seguir(listOf(Tramo(Lado.DERECHA, 30))); true } } catch (_: CamaraError) {}
        val ms = (c.horas[30] - c.horas[0]) / 1_000_000 // de la primera orden a la que la frena
        assertTrue("30 pasos deben durar 3 segundos y duraron $ms ms", ms in 2_950..3_050)
    }
    @Test fun `quieto deja de moverla de una`() = CamaraFalsa("x", dura = 700, cuadros = listOf(0 to clave1, 1 to sigue)).use { c ->
        val cam = Camara("127.0.0.1", c.id, "x", c.puerto); var n = 0
        try { cam.ver(true, {}) { if (n++ == 0) { cam.mover(Lado.ARRIBA); Thread.sleep(250) } else cam.quieta(); true } } catch (_: CamaraError) {}
        assertTrue(c.ordenes.count { it == listOf(1000, 1003) } in 1..4); assertEquals(listOf(1000, 1000), c.ordenes.last())
    }
    @Test fun `mantiene abierta la conexión de control, y sin ella igual se ve`() {
        CamaraFalsa("x", dura = 700, cuadros = listOf(0 to clave1)).use { ver(it, "x"); assertTrue("latidos ${it.latidos}", it.latidos >= 1) }
        CamaraFalsa("x", control = false, cuadros = listOf(0 to clave1)).use { assertArrayEquals(clave1, ver(it, "x").second[0].datos) }
    }
    @Test fun `deja de pedir video apenas quien mira se va`() = CamaraFalsa("x", cuadros = List(20) { 0 to clave1 }).use { c ->
        var n = 0; Camara("127.0.0.1", c.id, "x", c.puerto).ver(true, {}) { ++n < 3 }; assertEquals(3, n)
    }
    @Test fun `si la cámara no está, no se queda pegado`() {
        val libre = ServerSocket(0).use { it.localPort }
        try { Camara("127.0.0.1", 1, "x", libre).ver(true, {}) { true }; fail() } catch (e: CamaraError) { assertEquals("La cámara no contesta.", e.message); assertFalse(e.clave) }
    }
    @Test fun `lee el número y la dirección que manda la cámara al buscarla`() {
        assertEquals(Encontrada("192.168.1.50", 12345678), leerCamara("NVDEVRESULT^200^aa:bb:cc:00:11:22^192.168.1.50^255.255.255.0^192.168.1.1^5040^5050^5051^8800^7050^5040^12345678^0^1001"))
        assertNull(leerCamara("NVDEVSEARCH^100")); assertNull(leerCamara("NVDEVRESULT^200^x")); assertNull(leerCamara(""))
    }
}
