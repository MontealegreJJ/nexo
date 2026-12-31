package co.aria.widget

import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.IOException
import java.io.InputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.security.MessageDigest
import java.util.Base64
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

private val INICIO = byteArrayOf(0, 0, 0, 1)

/** El ancho y el alto que dicen los ajustes (SPS) de un video H.264. */
fun tamano(sps: ByteArray): Pair<Int, Int>? = try {
    val d = ByteArrayOutputStream(); var ceros = 0
    for (x in sps.drop(1)) { if (ceros >= 2 && x.toInt() == 3) { ceros = 0; continue }; d.write(x.toInt()); ceros = if (x.toInt() == 0) ceros + 1 else 0 }
    val b = d.toByteArray(); var i = 24
    fun u(n: Int): Int { var r = 0; repeat(n) { r = (r shl 1) or ((b[i shr 3].toInt() shr (7 - (i and 7))) and 1); i++ }; return r }
    fun ue(): Int { var n = 0; while (u(1) == 0) n++; return (1 shl n) - 1 + u(n) }
    val perfil = b[0].toInt() and 0xff; ue()
    var color = 1
    if (perfil in setOf(100, 110, 122, 244, 44, 83, 86, 118, 128)) {
        color = ue(); if (color == 3) u(1); ue(); ue(); u(1)
        if (u(1) == 1) repeat(if (color == 3) 12 else 8) { k ->
            if (u(1) == 1) { var va = 8; var sigue = 8; repeat(if (k < 6) 16 else 64) { if (sigue != 0) { val x = ue(); sigue = (va + (if (x % 2 == 1) (x + 1) / 2 else -(x / 2)) + 256) % 256 }; if (sigue != 0) va = sigue } }
        }
    }
    ue(); when (ue()) { 0 -> ue(); 1 -> { u(1); ue(); ue(); repeat(ue()) { ue() } } }
    ue(); u(1)
    val w = (ue() + 1) * 16; val altos = ue() + 1; val campos = 2 - u(1); var h = altos * 16 * campos; var ancho = w
    if (campos == 2) u(1); u(1)
    if (u(1) == 1) { val x = if (color == 0 || color == 3) 1 else 2; val y = (if (color == 1) 2 else 1) * campos; ancho -= x * (ue() + ue()); h -= y * (ue() + ue()) }
    (ancho to h).takeIf { ancho in 16..8192 && h in 16..8192 }
} catch (_: IndexOutOfBoundsException) { null }

/** Junta los paquetes de red en cuadros. Empieza en uno entero, y si se pierde un pedazo espera al siguiente. */
class Rtp(private val h265: Boolean) {
    private val junta = ByteArrayOutputStream()
    private var hora = -1L; private var toca = -1; private var ms90 = 0L; private var ultima = -1L
    private var entero = false; private var imagen = false; private var roto = false; private var sirve = false; private var partida = false
    /** Los ajustes del último video, para saber su tamaño. */
    var sps: ByteArray? = null; private set

    fun meter(p: ByteArray): List<Cuadro> {
        if (p.size < 13) return emptyList()
        fun x(i: Int) = p[i].toInt() and 0xff
        var i = 12 + 4 * (x(0) and 15)
        if (x(0) and 16 != 0) { if (p.size < i + 4) return emptyList(); i += 4 + 4 * ((x(i + 2) shl 8) or x(i + 3)) }
        val fin = p.size - (if (x(0) and 32 != 0) x(p.size - 1) else 0)
        if (i >= fin) return emptyList()
        val sale = mutableListOf<Cuadro>()
        val n = (x(2) shl 8) or x(3); val t = (4..7).fold(0L) { a, k -> (a shl 8) or x(k).toLong() }
        if (hora >= 0 && t != hora) cerrar()?.let { sale += it }
        if (toca >= 0 && n != toca) { roto = true; partida = false }
        toca = (n + 1) and 0xffff; hora = t
        pieza(p.copyOfRange(i, fin))
        if (x(1) and 128 != 0 && imagen) cerrar()?.let { sale += it }
        return sale
    }

    private fun tipo(c: Int) = if (h265) (c shr 1) and 63 else c and 31
    private fun poner(d: ByteArray, de: Int = 0, hasta: Int = d.size) {
        if (de >= hasta) return
        junta.write(INICIO); junta.write(d, de, hasta - de); mirar(d.copyOfRange(de, minOf(hasta, de + 64)))
    }
    private fun mirar(d: ByteArray) {
        val t = tipo(d[0].toInt())
        if (h265) { if (t < 32) imagen = true; if (t in 16..21) entero = true }
        else { if (t in 1..5) imagen = true; if (t == 5) entero = true; if (t == 7 && tamano(d) != null) sps = d }
    }
    private fun pieza(d: ByteArray) {
        val t = tipo(d[0].toInt()); val cabeza = if (h265) 2 else 1
        if (t == (if (h265) 48 else 24)) { // varias pequeñas en un solo paquete
            var i = cabeza
            while (i + 2 <= d.size) { val n = ((d[i].toInt() and 0xff) shl 8) or (d[i + 1].toInt() and 0xff); i += 2; if (i + n > d.size) return; poner(d, i, i + n); i += n }
        } else if (t == (if (h265) 49 else 28)) { // un pedazo de una grande
            if (d.size <= cabeza + 1) return
            val f = d[cabeza].toInt() and 0xff; val suyo = if (h265) f and 63 else f and 31
            if (f and 128 != 0) {
                partida = true; val c = if (h265) byteArrayOf(((d[0].toInt() and 0x81) or (suyo shl 1)).toByte(), d[1]) else byteArrayOf(((d[0].toInt() and 0xe0) or suyo).toByte())
                junta.write(INICIO); junta.write(c); mirar(c + d.copyOfRange(cabeza + 1, minOf(d.size, cabeza + 65)))
                // Las V380 meten los ajustes y la imagen completa en una sola pieza, marcada como si fueran solo ajustes
                if (!h265 && suyo == 7) for (i in cabeza + 1 until minOf(d.size, 400) - 3) if (d[i].toInt() == 0 && d[i + 1].toInt() == 0 && d[i + 2].toInt() == 1) mirar(d.copyOfRange(i + 3, minOf(d.size, i + 67)))
            } else if (!partida) { roto = true; return }
            junta.write(d, cabeza + 1, d.size - cabeza - 1)
            if (f and 64 != 0) partida = false
        } else if (t in 1 until (if (h265) 48 else 24)) poner(d)
    }
    private fun cerrar(): Cuadro? {
        if (!imagen && !roto) return null // solo iban los ajustes: van con el cuadro que sigue
        if (roto) sirve = false else if (entero) sirve = true
        if (ultima >= 0) ms90 += (hora - ultima).toInt().toLong(); ultima = hora
        val q = if (sirve) Cuadro(junta.toByteArray(), entero, ms90 / 90, h265) else null
        junta.reset(); entero = false; imagen = false; roto = false; partida = false
        return q
    }
}

/**
 * Lee una cámara que da el video en el formato estándar de la red de la casa: RTSP para ver y ONVIF para moverla.
 * Es el caso de las V380 nuevas cuando se les prende ONVIF; con otras rutas y puertos sirve para otras marcas.
 */
class CamaraRed(private val ip: String, private val clave: String, private val usuario: String = "admin", private val alta: String = "/live/ch00_0", private val baja: String = "/live/ch00_1",
    private val puerto: Int = 554, private val onvif: Int = 8899) : Lector {
    private class Respuesta(val codigo: Int, val cabeza: String, val cuerpo: String) { fun dato(n: String) = Regex("(?im)^$n: *(.*?)\\s*$").find(cabeza)?.groupValues?.get(1) }
    private class Motor(val ruta: String, val perfil: String)
    private class Orden(val lado: Lado, val hasta: Long)
    @Volatile private var orden: Orden? = null
    private val pasos = java.util.concurrent.LinkedBlockingQueue<Lado>() // un toque corto también cuenta, aunque se suelte enseguida

    override fun mover(l: Lado) { if (orden?.let { it.lado == l && it.hasta > System.nanoTime() } != true) pasos.offer(l); orden = Orden(l, System.nanoTime() + 700_000_000) }
    override fun quieta() { orden = null }
    /** Estas cámaras dicen que guardan posiciones, pero la de Juan no vuelve a ellas: no se ofrecen. */
    override fun guardarEn(n: Int) {}
    override fun irA(n: Int) {}

    private fun abrir(p: Int, ms: Int) = Socket().apply { try { connect(InetSocketAddress(ip, p), ms) } catch (e: IOException) { close(); throw e }; soTimeout = 10_000; tcpNoDelay = true }

    override fun ver(alta: Boolean, alAbrir: (Video) -> Unit, alCuadro: (Cuadro) -> Boolean) {
        val s = try { abrir(puerto, 5_000) } catch (_: IOException) { throw CamaraError("La cámara no da el video. Préndele ONVIF en V380 Pro.") }
        val motor = FutureTask { try { motor() } catch (_: IOException) { null } }.also { thread(name = "camara-motor", isDaemon = true) { it.run() } }
        try { s.use { Charla(it, "rtsp://$ip:$puerto" + if (alta) this.alta else baja).ver(motor, alAbrir, alCuadro) } }
        catch (e: CamaraError) { throw e }
        catch (e: SocketTimeoutException) { throw CamaraError("La cámara dejó de contestar.") }
        catch (e: IOException) { throw CamaraError("Se cortó la conexión con la cámara.") }
        finally { orden = null }
    }

    // ---------- el video ----------
    private inner class Charla(private val s: Socket, private val url: String) {
        private val entra = s.getInputStream().buffered(65_536); private val sale = s.getOutputStream()
        private var cuenta = 0; private var reto: String? = null

        private fun decir(que: String, a: String, mas: String = "") = synchronized(sale) {
            val permiso = reto?.let { "Authorization: ${permiso(it, que, a)}\r\n" } ?: ""
            sale.write("$que $a RTSP/1.0\r\nCSeq: ${++cuenta}\r\n$permiso${mas}User-Agent: Aria\r\n\r\n".toByteArray()); sale.flush()
        }
        private fun oir(): Respuesta {
            val c = cabeza(entra); val n = Regex("(?i)Content-Length: *(\\d+)").find(c)?.groupValues?.get(1)?.toInt() ?: 0
            return Respuesta(Regex("^RTSP/\\d\\.\\d (\\d+)").find(c)?.groupValues?.get(1)?.toInt() ?: 0, c, String(leer(entra, n.coerceIn(0, 100_000))))
        }
        private fun pedir(que: String, a: String, mas: String = ""): Respuesta {
            decir(que, a, mas); var r = oir()
            if (r.codigo == 401) {
                if (clave.isEmpty()) throw CamaraError("Esa cámara pide clave.", clave = true)
                val retos = Regex("(?im)^WWW-Authenticate: *(.*?)\\s*$").findAll(r.cabeza).map { it.groupValues[1] }.toList()
                reto = retos.firstOrNull { it.startsWith("Digest", true) } ?: retos.firstOrNull() ?: throw CamaraError("La cámara no me dejó entrar.")
                decir(que, a, mas); r = oir()
                if (r.codigo == 401) throw CamaraError("La clave de la cámara no es esa.", clave = true)
            }
            if (r.codigo != 200) throw CamaraError("La cámara no quiso dar el video (${r.codigo}).")
            return r
        }

        fun ver(motor: FutureTask<Motor?>, alAbrir: (Video) -> Unit, alCuadro: (Cuadro) -> Boolean) {
            val d = pedir("DESCRIBE", url, "Accept: application/sdp\r\n")
            val video = d.cuerpo.split(Regex("(?m)^m=")).drop(1).firstOrNull { it.startsWith("video") } ?: throw CamaraError("La cámara no mandó video.")
            val h265 = Regex("(?i)H265/|HEVC/").containsMatchIn(video)
            if (!h265 && !video.contains("H264/", true)) throw CamaraError("La cámara manda un video que no sé abrir.")
            val base = (d.dato("Content-Base") ?: url).trim(); val pista = Regex("(?m)^a=control:(\\S+)").find(video)?.groupValues?.get(1) ?: ""
            val donde = when { pista.isEmpty() || pista == "*" -> base; pista.startsWith("rtsp://") -> pista; else -> base.trimEnd('/') + "/" + pista }
            val turno = pedir("SETUP", donde, "Transport: RTP/AVP/TCP;unicast;interleaved=0-1\r\n").dato("Session") ?: throw CamaraError("La cámara no quiso dar el video.")
            val sesion = "Session: ${turno.substringBefore(';').trim()}\r\n"
            val cada = ((Regex("timeout=(\\d+)").find(turno)?.groupValues?.get(1)?.toLong() ?: 60) * 500).coerceIn(1_000, 25_000)
            pedir("PLAY", base, sesion + "Range: npt=0.000-\r\n")
            thread(name = "camara-latido", isDaemon = true) { try { while (!s.isClosed) { Thread.sleep(cada); decir("GET_PARAMETER", base, sesion) } } catch (_: IOException) {} catch (_: InterruptedException) {} }

            val rtp = Rtp(h265); var abierta = false
            while (true) {
                entra.mark(1)
                val c = entra.read(); if (c < 0) throw EOFException()
                if (c != '$'.code) { entra.reset(); oir(); continue } // contesta el latido en medio del video
                val h = leer(entra, 3); val p = leer(entra, ((h[1].toInt() and 0xff) shl 8) or (h[2].toInt() and 0xff))
                if (h[0].toInt() != 0) continue
                for (q in rtp.meter(p)) {
                    if (!abierta) {
                        abierta = true; val m = try { motor.get(3, TimeUnit.SECONDS) } catch (_: Exception) { null }
                        val (w, a) = rtp.sps?.let { tamano(it) } ?: (1280 to 720)
                        pasos.clear(); m?.let { obedecer(it) { !s.isClosed } }
                        alAbrir(Video(w, a, m != null))
                    }
                    if (!alCuadro(q)) { try { decir("TEARDOWN", base, sesion) } catch (_: IOException) {}; return }
                }
            }
        }
    }

    private fun permiso(reto: String, que: String, a: String): String {
        if (!reto.startsWith("Digest", true)) return "Basic " + Base64.getEncoder().encodeToString("$usuario:$clave".toByteArray())
        fun dato(n: String) = Regex("(?i)$n=\"([^\"]*)\"").find(reto)?.groupValues?.get(1) ?: ""
        fun md5(t: String) = MessageDigest.getInstance("MD5").digest(t.toByteArray()).joinToString("") { "%02x".format(it) }
        val r = md5(md5("$usuario:${dato("realm")}:$clave") + ":" + dato("nonce") + ":" + md5("$que:$a"))
        return "Digest username=\"$usuario\", realm=\"${dato("realm")}\", nonce=\"${dato("nonce")}\", uri=\"$a\", response=\"$r\""
    }

    // ---------- moverla ----------
    private fun preguntar(ruta: String, que: String): String = abrir(onvif, 2_000).use { s ->
        s.soTimeout = 3_000
        val sobre = "<s:Envelope xmlns:s=\"http://www.w3.org/2003/05/soap-envelope\">${firma()}<s:Body>$que</s:Body></s:Envelope>".toByteArray()
        s.getOutputStream().apply { write("POST $ruta HTTP/1.1\r\nHost: $ip:$onvif\r\nContent-Type: application/soap+xml; charset=utf-8\r\nContent-Length: ${sobre.size}\r\nConnection: close\r\n\r\n".toByteArray() + sobre); flush() }
        val e = s.getInputStream().buffered(); val c = cabeza(e); val n = Regex("(?i)Content-Length: *(\\d+)").find(c)?.groupValues?.get(1)?.toInt()
        val r = if (n != null) String(leer(e, n.coerceIn(0, 500_000))) else String(e.readBytes())
        if (!c.contains(" 200 ")) throw IOException("ONVIF ${c.lineSequence().first()}")
        r
    }
    /** Con clave, ONVIF la pide mezclada con la hora y un número al azar, para que no viaje a la vista. */
    private fun firma(): String {
        if (clave.isEmpty()) return ""
        val azar = ByteArray(16).also { java.security.SecureRandom().nextBytes(it) }; val hora = java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS).toString(); val b = Base64.getEncoder()
        val r = b.encodeToString(MessageDigest.getInstance("SHA-1").digest(azar + hora.toByteArray() + clave.toByteArray())); val o = "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss"
        return "<s:Header><Security xmlns=\"$o-wssecurity-secext-1.0.xsd\"><UsernameToken><Username>$usuario</Username><Password Type=\"$o-username-token-profile-1.0#PasswordDigest\">$r</Password><Nonce>${b.encodeToString(azar)}</Nonce><Created xmlns=\"$o-wssecurity-utility-1.0.xsd\">$hora</Created></UsernameToken></Security></s:Header>"
    }
    private fun motor(): Motor? {
        val c = preguntar("/onvif/device_service", "<GetCapabilities xmlns=\"http://www.onvif.org/ver10/device/wsdl\"><Category>All</Category></GetCapabilities>")
        fun ruta(n: String) = Regex("<\\w+:$n>\\s*<\\w+:XAddr>https?://[^/<]+(/[^<]*)").find(c)?.groupValues?.get(1)
        val mueve = ruta("PTZ") ?: return null
        val p = preguntar(ruta("Media") ?: return null, "<GetProfiles xmlns=\"http://www.onvif.org/ver10/media/wsdl\"/>")
        val uno = p.split(Regex("<\\w+:Profiles ")).drop(1).firstOrNull { "PTZConfiguration" in it } ?: return null
        return Motor(mueve, Regex("token=\"([^\"]+)\"").find(uno.substringBefore('>'))?.groupValues?.get(1) ?: return null)
    }
    /** Cada orden mueve la cámara un pasito: mientras se pida, se repite. */
    private fun obedecer(m: Motor, vivo: () -> Boolean) = thread(name = "camara-mover", isDaemon = true) {
        fun mandar(que: String, dentro: String) = try { preguntar(m.ruta, "<$que xmlns=\"http://www.onvif.org/ver20/ptz/wsdl\"><ProfileToken>${m.perfil}</ProfileToken>$dentro</$que>") } catch (_: IOException) { "" }
        var seMueve = false
        try {
            while (vivo()) {
                val lado = pasos.poll(if (seMueve) 0 else 100, TimeUnit.MILLISECONDS) ?: orden?.takeIf { it.hasta > System.nanoTime() }?.lado
                if (lado != null) {
                    val desde = System.nanoTime(); seMueve = true
                    val (x, y) = when (lado) { Lado.IZQUIERDA -> -VA to 0.0; Lado.DERECHA -> VA to 0.0; Lado.ARRIBA -> 0.0 to VA; Lado.ABAJO -> 0.0 to -VA }
                    mandar("ContinuousMove", "<Velocity><PanTilt x=\"$x\" y=\"$y\" xmlns=\"http://www.onvif.org/ver10/schema\"/></Velocity>")
                    Thread.sleep((300 - (System.nanoTime() - desde) / 1_000_000).coerceIn(0, 300))
                } else if (seMueve) { seMueve = false; mandar("Stop", "<PanTilt>true</PanTilt><Zoom>false</Zoom>") }
            }
        } catch (_: InterruptedException) {}
    }

    private companion object {
        const val VA = 0.5
        fun leer(e: InputStream, n: Int): ByteArray { val b = ByteArray(n); var i = 0; while (i < n) { val k = e.read(b, i, n - i); if (k < 0) throw EOFException(); i += k }; return b }
        fun cabeza(e: InputStream): String {
            val t = StringBuilder()
            while (!t.endsWith("\r\n\r\n")) { val c = e.read(); if (c < 0) throw EOFException(); t.append(c.toChar()); if (t.length > 20_000) throw IOException("respuesta muy larga") }
            return t.toString()
        }
    }
}
