package co.aria.widget

import java.io.DataInputStream
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec
import kotlin.concurrent.thread

/** Un cuadro del video tal como lo comprimió la cámara. [entero] = se puede ver sin los anteriores. */
class Cuadro(val datos: ByteArray, val entero: Boolean, val ms: Long, val h265: Boolean)
/** [mueve] = la cámara dice que tiene motor. */
class Video(val ancho: Int, val alto: Int, val mueve: Boolean)
/** Hacia dónde moverla, con los números que usa la cámara. */
enum class Lado(val gira: Int, val sube: Int) { IZQUIERDA(1001, 1000), DERECHA(1002, 1000), ARRIBA(1000, 1003), ABAJO(1000, 1004) }
data class Encontrada(val ip: String, val id: Int)
/** [clave] = la cámara contestó, pero no aceptó la clave: insistir no sirve. */
class CamaraError(m: String, val clave: Boolean = false) : IOException(m)

/** Lo que contesta una V380 cuando se le pregunta quién es. Null = no es una cámara. */
fun leerCamara(t: String): Encontrada? {
    val p = t.split("^")
    if (p.size < 13 || p[0] != "NVDEVRESULT") return null
    return Encontrada(p[3], p[12].toIntOrNull() ?: return null)
}

/**
 * Lee una cámara V380 directo por el wifi de la casa, sin la nube de V380.
 * Tres conexiones: en la primera se dice la clave y la cámara da un permiso; la segunda se queda abierta para que
 * obedezca (moverse), y por la tercera llega el video.
 * La forma de los mensajes sale de prsyahmi/v380 y aqibshabbirdev/v380-cctv (los dos con licencia MIT).
 */
class Camara(private val ip: String, private val id: Int, private val clave: String, private val puerto: Int = 8800, private val cuello: Cuello = Cuello()) {
    private class Permiso(val numero: Int, val version: Int, val mueve: Boolean)
    private class Orden(val lado: Lado, val hasta: Long)
    @Volatile private var orden: Orden? = null

    /** Mueve la cámara un ratico: hay que repetirlo mientras se quiera seguir. Si quien la mueve se queda sin internet, se frena sola. */
    fun mover(l: Lado) { plan = null; orden = Orden(l, System.nanoTime() + 700_000_000) }
    fun quieta() { orden = null; plan = null }

    private class Plan(val tramos: List<Tramo>, val alTerminar: () -> Unit)
    @Volatile private var plan: Plan? = null
    @Volatile private var quietud = Quietud()
    /** Hace los tramos uno por uno. Si mientras tanto alguien la mueve o la para, los deja ([alTerminar] no se llama). */
    fun seguir(tramos: List<Tramo>, alTerminar: () -> Unit = {}) { orden = null; plan = Plan(tramos, alTerminar) }
    private class OtroUsuario : IOException()

    private fun abrir(): Socket = Socket().apply {
        try { connect(InetSocketAddress(ip, puerto), 5_000) } catch (e: IOException) { close(); throw CamaraError("La cámara no contesta.") }
        soTimeout = 10_000; tcpNoDelay = true
    }

    /** En las cámaras nuevas el usuario es su mismo número; en las viejas, admin. */
    private fun entrar(): Permiso {
        for (u in listOf(id.toString(), "admin")) try { return entrar(u) } catch (_: OtroUsuario) {}
        throw CamaraError("La cámara no aceptó el usuario.")
    }

    private fun entrar(usuario: String): Permiso = abrir().use { s ->
        val azar = ByteArray(16).also { SecureRandom().nextBytes(it) }.map { LETRAS[(it.toInt() and 0xff) % LETRAS.length].code.toByte() }.toByteArray()
        val p = le(520).apply {
            putInt(0, 1167); putInt(4, 1022); put(8, 31); putInt(9, 1); putInt(13, id)
            poner(49, usuario.toByteArray()); poner(81, azar)
            poner(97, aes(Cipher.ENCRYPT_MODE, azar, aes(Cipher.ENCRYPT_MODE, FIJA, clave.toByteArray().copyOf(48))))
        }.array()
        s.getOutputStream().apply { write(p); flush() }
        val r = ByteArray(256); DataInputStream(s.getInputStream()).readFully(r)
        val b = ByteBuffer.wrap(r).order(ByteOrder.LITTLE_ENDIAN)
        when (val como = b.getInt(4)) {
            1001 -> Permiso(b.getInt(13), r[12].toInt() and 0xff, r[67].toInt() != 0)
            1012 -> throw CamaraError("La clave de la cámara no es esa.", clave = true)
            1011 -> throw OtroUsuario()
            else -> throw CamaraError("La cámara no me dejó entrar ($como).")
        }
    }

    /** Pide el video y lo entrega cuadro por cuadro hasta que [alCuadro] diga false. Bloquea. */
    fun ver(alta: Boolean, alAbrir: (Video) -> Unit, alCuadro: (Cuadro) -> Boolean) = try {
        val permiso = entrar()
        val control = controlar(permiso)
        try { abrir().use { s -> leer(s, control, permiso, alta, alAbrir, alCuadro) } } finally { control?.close() }
    } catch (e: CamaraError) { throw e }
    catch (e: SocketTimeoutException) { throw CamaraError("La cámara dejó de contestar.") }
    catch (e: IOException) { throw CamaraError("Se cortó la conexión con la cámara.") }

    /** La conexión que la cámara espera abierta para obedecer. Si no la acepta, igual se puede ver. */
    private fun controlar(permiso: Permiso): Socket? {
        val s = abrir()
        try {
            s.getOutputStream().apply { write(le(256).apply { putInt(0, 377); putInt(4, id); putInt(8, permiso.numero) }.array()); flush() }
            val r = ByteArray(16); s.soTimeout = 3_000; DataInputStream(s.getInputStream()).readFully(r)
            if (ByteBuffer.wrap(r).order(ByteOrder.LITTLE_ENDIAN).getInt(4) == 1001) return s
        } catch (_: IOException) {}
        s.close(); return null
    }

    /** Mientras se ve el video: cada 100 ms manda el movimiento que haya, y cada 3 s avisa que sigue ahí. */
    private fun mandar(sale: java.io.OutputStream, control: Socket?, vivo: () -> Boolean) = thread(name = "camara-mandar", isDaemon = true) {
        var antes: Lado? = null; var seMueve = false; var latido = 0L; var mio: Plan? = null; var cual = 0; var van = 0; var descanso = 0
        var toca = System.nanoTime() // a qué hora va la próxima: el motor va por tiempo, así que un atraso no se puede ir sumando
        try {
            while (vivo()) {
                val ya = System.nanoTime(); val p = plan
                if (p !== mio) { mio = p; cual = 0; van = 0; descanso = 0; quietud = Quietud() }
                val t = p?.tramos?.getOrNull(cual); var lado = orden?.takeIf { it.hasta > ya }?.lado
                if (p != null && lado == null) {
                    if (t == null) { plan = null; mio = null; p.alTerminar() }
                    else if (descanso > 0) { if (--descanso == 0) quietud = Quietud() } // entre un lado y otro se deja quieta un momento
                    else if (van >= t.pasos || (t.hastaTope && quietud.paro())) {
                        if (t.hastaTope) cuello.enTope(t.lado, if (van >= t.pasos) van else maxOf(1, van - DEMORA))
                        cual++; van = 0; descanso = 5
                    } else { lado = t.lado; van++ }
                }
                if (lado != null || seMueve) { sale.write(le(16).apply { put(0, 0xaa.toByte()); putShort(4, 1000); putShort(6, 1000); putShort(8, (lado?.gira ?: 1000).toShort()); putShort(10, (lado?.sube ?: 1000).toShort()) }.array()); sale.flush() }
                if (lado != null) { if (lado != antes) cuello.arranco(); cuello.paso(lado) }
                antes = lado
                seMueve = lado != null
                if (control != null && ya - latido > 3_000_000_000) { control.getOutputStream().apply { write(ByteArray(16).also { it[0] = 0xbc.toByte() }); flush() }; latido = ya }
                toca += 100_000_000; val falta = toca - System.nanoTime()
                if (falta > 0) Thread.sleep(falta / 1_000_000, (falta % 1_000_000).toInt()) else if (falta < -500_000_000) toca = System.nanoTime() // se quedó pegado: empieza de nuevo
            }
        } catch (_: IOException) {} catch (_: InterruptedException) {}
    }

    private fun leer(s: Socket, control: Socket?, permiso: Permiso, alta: Boolean, alAbrir: (Video) -> Unit, alCuadro: (Cuadro) -> Boolean) {
        val sale = s.getOutputStream(); val entra = DataInputStream(s.getInputStream().buffered(65_536))
        sale.write(le(256).apply { putInt(0, 301); putInt(4, id); putShort(12, 20); putInt(14, permiso.numero); putInt(22, 0x1001); putInt(26, if (alta) 1 else 0) }.array()); sale.flush()
        val r = ByteArray(24).also { entra.readFully(it) }; val b = ByteBuffer.wrap(r).order(ByteOrder.LITTLE_ENDIAN)
        val como = b.getInt(4)
        if (b.getInt(0) != 401 || como !in ACEPTA) throw CamaraError("La cámara no quiso dar el video ($como).")
        val cifrado = permiso.version > 30 && b.getShort(8).toInt() != 21
        alAbrir(Video(b.getInt(10), b.getInt(14), permiso.mueve))
        sale.write(le(256).apply { putInt(0, 303); putShort(4, 0x3001) }.array()); sale.flush()

        val abre = Cipher.getInstance("AES/ECB/NoPadding").apply { init(Cipher.DECRYPT_MODE, SecretKeySpec(le(16).putInt(permiso.numero).put(COLA).array(), "AES")) }
        val h = ByteArray(12); entra.readFully(h)
        mandar(sale, control) { !s.isClosed }
        while (!esCabeza(h)) { h.copyInto(h, 0, 1); h[11] = entra.readByte() } // lo que mande antes del primer pedazo cambia según el modelo
        val junta = java.io.ByteArrayOutputStream(); var toca = 0; var empezo = false
        while (true) {
            if (h[0] == 0x7f.toByte()) {
                if (!esCabeza(h)) throw CamaraError("La cámara mandó algo que no entiendo.")
                val tipo = h[1].toInt(); val total = u16(h, 3); val va = u16(h, 5)
                val trozo = ByteArray(u16(h, 7)).also { entra.readFully(it) }
                if (tipo in VIDEO) {
                    if (va == 0) { junta.reset(); toca = 0 }
                    if (va == toca) { junta.write(trozo); toca++ } else toca = -1 // se perdió un pedazo: ese cuadro no sirve
                    if (va == total - 1 && toca == total) {
                        val entero = tipo == 0x00 || tipo == 0x28
                        val q = armar(junta.toByteArray(), if (cifrado) abre else null, entero, tipo >= 0x28)
                        if (!entero) quietud.cuadro(junta.size())
                        if (q != null) { empezo = empezo || entero; if (empezo && !alCuadro(q)) return }
                    }
                }
            } else if (h[0] != 0x1f.toByte() && h[0] != 0x6f.toByte()) throw CamaraError("La cámara mandó algo que no entiendo.")
            entra.readFully(h)
        }
    }

    /** Quita los 16 bytes del comienzo (ahí va la hora) y abre lo cifrado: 64 de cada 80 bytes. */
    private fun armar(todo: ByteArray, abre: Cipher?, entero: Boolean, h265: Boolean): Cuadro? {
        if (todo.size <= 16) return null
        val ms = ByteBuffer.wrap(todo).order(ByteOrder.LITTLE_ENDIAN).getLong(8); val d = todo.copyOfRange(16, todo.size)
        if (abre != null) { var i = 0; while (i + 64 <= d.size) { abre.update(d, i, 64).copyInto(d, i); i += 80 } }
        val i = (0..minOf(64, d.size - 4)).firstOrNull { d[it].toInt() == 0 && d[it + 1].toInt() == 0 && (d[it + 2].toInt() == 1 || (d[it + 2].toInt() == 0 && d[it + 3].toInt() == 1)) } ?: return null
        return Cuadro(if (i == 0) d else d.copyOfRange(i, d.size), entero, ms, h265)
    }

    companion object {
        private const val LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
        private val FIJA = "macrovideo+*#!^@".toByteArray()
        private val COLA = byteArrayOf(0x5c, 0x79, 0x14, 0x2c, 0x46, 0x23, 0x81.toByte(), 0x61, 0xf0.toByte(), 0x0d, 0x80.toByte(), 0x82.toByte())
        private const val DEMORA = 13 // pasos que alcanza a mandar antes de darse cuenta de que ya llegó
        private val VIDEO = setOf(0x00, 0x01, 0x28, 0x29)
        private val ACEPTA = setOf(402, 1001, 0, -11, -12)

        private fun le(n: Int) = ByteBuffer.allocate(n).order(ByteOrder.LITTLE_ENDIAN)
        private fun ByteBuffer.poner(en: Int, d: ByteArray) { d.copyInto(array(), en) }
        private fun aes(modo: Int, k: ByteArray, d: ByteArray) = Cipher.getInstance("AES/ECB/NoPadding").run { init(modo, SecretKeySpec(k, "AES")); doFinal(d) }
        private fun u16(h: ByteArray, i: Int) = (h[i].toInt() and 0xff) or ((h[i + 1].toInt() and 0xff) shl 8)
        private fun esCabeza(h: ByteArray) = h[0] == 0x7f.toByte() && u16(h, 3) > 0 && u16(h, 5) < u16(h, 3) && u16(h, 7) in 1..20_000

        /** Dónde está la cámara [id] en el wifi. Bloquea hasta [ms]. */
        fun buscar(id: Int, ms: Long = 6_000): Encontrada? = buscarTodas(ms, id).firstOrNull { it.id == id }

        /** Pregunta en el wifi cuáles V380 hay; con [hasta], para apenas aparezca esa. */
        @Synchronized // las respuestas llegan a un puerto fijo: de a una búsqueda
        fun buscarTodas(ms: Long = 4_000, hasta: Int? = null): List<Encontrada> {
            val halladas = linkedMapOf<Int, Encontrada>()
            try {
                DatagramSocket(null).use { s ->
                    s.reuseAddress = true; s.broadcast = true; s.bind(InetSocketAddress(10009)); s.soTimeout = 500
                    val p = "NVDEVSEARCH^100".toByteArray(); val fin = System.currentTimeMillis() + ms
                    while (System.currentTimeMillis() < fin && (hasta == null || hasta !in halladas)) {
                        try { s.send(DatagramPacket(p, p.size, InetAddress.getByName("255.255.255.255"), 10008)) } catch (_: IOException) {}
                        try { val r = DatagramPacket(ByteArray(1024), 1024); s.receive(r); leerCamara(String(r.data, 0, r.length))?.let { halladas[it.id] = it } } catch (_: SocketTimeoutException) {}
                    }
                }
            } catch (_: IOException) {}
            return halladas.values.toList()
        }
    }
}
