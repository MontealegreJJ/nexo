package co.aria.widget

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import org.webrtc.DataChannel
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import java.nio.ByteBuffer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/** Lo que pide la app mientras mira. */
class Pide(val ver: String?, val alta: Boolean, val mover: Lado?, val quieta: Boolean, val ir: String?, val guardar: String?, val borrar: String?, val calibrar: Boolean)
fun leerPide(t: String): Pide? = try {
    val j = JSONObject(t)
    Pide(j.optString("ver").ifEmpty { null }, j.optBoolean("alta", true), Lado.entries.firstOrNull { it.name == j.optString("mover").uppercase() }, j.optBoolean("quieta"),
        j.nombre("ir"), j.nombre("guardar"), j.nombre("borrar"), j.optBoolean("calibrar"))
} catch (_: Exception) { null }

private fun JSONObject.nombre(k: String) = optString(k).trim().take(30).ifEmpty { null }

/** La app quiere ver las cámaras: su mitad del saludo entre los dos aparatos. */
fun leerOferta(j: JSONObject?): String? {
    val lista = j?.optJSONArray("acciones") ?: return null
    return (0 until lista.length()).mapNotNull { lista.optJSONObject(it) }.firstOrNull { it.optString("tipo") == "camara" }?.optString("oferta")?.ifEmpty { null }
}

/** Un cuadro en pedazos que quepan en un mensaje. Adelante van 5 bytes: qué es (1 entero, 2 H.265, 4 último pedazo) y la hora de la cámara. */
fun trozos(q: Cuadro, max: Int = 60_000): List<ByteArray> {
    val util = max - 5; val n = (q.datos.size + util - 1) / util
    return List(n) { i ->
        val va = q.datos.copyOfRange(i * util, minOf((i + 1) * util, q.datos.size))
        val que = (if (q.entero) 1 else 0) or (if (q.h265) 2 else 0) or (if (i == n - 1) 4 else 0)
        ByteBuffer.allocate(5 + va.size).put(que.toByte()).putInt(q.ms.toInt()).put(va).array()
    }
}

/** Si se acumula lo que falta por mandar, bota cuadros hasta el próximo entero: mejor un salto que ver con atraso. */
class Freno(private val tope: Long) {
    private var salta = false
    fun pasa(entero: Boolean, pendiente: Long): Boolean {
        if (pendiente > tope) salta = true else if (entero) salta = false
        return !salta
    }
}

/**
 * Pasa el video de las cámaras a la app, directo entre los dos aparatos y cifrado (WebRTC). El Moto solo abre
 * la cámara que se está mirando, y la suelta apenas la app se cierra.
 */
object Puente {
    private const val MAX_VIENDO = 3
    private val abiertas = mutableListOf<Sesion>()
    private var fabrica: PeerConnectionFactory? = null

    private fun fabrica(ctx: Context) = fabrica ?: run {
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(ctx.applicationContext).createInitializationOptions())
        PeerConnectionFactory.builder().createPeerConnectionFactory().also { fabrica = it }
    }

    /** La mitad del saludo que le toca al Moto, o null si no se pudo. Bloquea unos segundos. */
    fun contestar(ctx: Context, oferta: String): String? {
        val s = Sesion(ctx.applicationContext)
        val vieja = synchronized(abiertas) { abiertas += s; if (abiertas.size > MAX_VIENDO) abiertas.first() else null }
        vieja?.cerrar()
        return s.saludar(fabrica(ctx), oferta) ?: run { s.cerrar(); null }
    }

    private class Sesion(private val ctx: Context) : PeerConnection.Observer, DataChannel.Observer {
        private val hilo = Executors.newSingleThreadExecutor() // WebRTC no deja cerrar nada desde sus propios avisos
        private val juntos = CountDownLatch(1)
        private var pc: PeerConnection? = null
        @Volatile private var canal: DataChannel? = null
        @Volatile private var camara: Camara? = null
        @Volatile private var viendo = 0
        @Volatile private var turno = 0
        @Volatile private var visto = System.currentTimeMillis() + 30_000 // para saludarse tiene más tiempo
        @Volatile private var cerrada = false

        fun saludar(f: PeerConnectionFactory, oferta: String): String? {
            val c = PeerConnection.RTCConfiguration(listOf(PeerConnection.IceServer.builder(listOf("stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302")).createIceServer()))
            c.sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            val p = f.createPeerConnection(c, this) ?: return null
            pc = p
            val listo = CountDownLatch(1); var bien = false
            val fin = { ok: Boolean -> bien = ok; listo.countDown() }
            p.setRemoteDescription(Paso({ p.createAnswer(Paso(alCrear = { d -> p.setLocalDescription(Paso({ fin(true) }, falla = { fin(false) }), d) }, falla = { fin(false) }), MediaConstraints()) }, falla = { fin(false) }), SessionDescription(SessionDescription.Type.OFFER, oferta))
            if (!listo.await(6, TimeUnit.SECONDS) || !bien) return null
            juntos.await(2_500, TimeUnit.MILLISECONDS) // las direcciones por donde se pueden encontrar
            thread(name = "camara-vigila", isDaemon = true) {
                while (!cerrada) { Thread.sleep(2_000); if (System.currentTimeMillis() - visto > 20_000) cerrar() } // la app avisa cada 5 s que sigue ahí
            }
            return p.localDescription?.description
        }

        fun cerrar() {
            synchronized(abiertas) { if (cerrada) return; cerrada = true; abiertas -= this }
            turno++; camara = null
            hilo.execute { try { canal?.dispose() } catch (_: Exception) {}; try { pc?.dispose() } catch (_: Exception) {}; canal = null; pc = null }
            hilo.shutdown()
        }

        private fun decir(j: JSONObject) = mandar(j.toString().toByteArray(), false)
        private fun mandar(b: ByteArray, binario: Boolean) = try { canal?.send(DataChannel.Buffer(ByteBuffer.wrap(b), binario)) ?: false } catch (_: IllegalStateException) { false }

        private fun ver(nombre: String, alta: Boolean) {
            val mio = ++turno
            thread(name = "camara-ver", isDaemon = true) {
                camara = null
                val aqui = { mio == turno && !cerrada }
                try {
                    val g = Camaras.lista(ctx).firstOrNull { it.nombre.equals(nombre, true) } ?: throw CamaraError("No conozco la cámara $nombre.")
                    val clave = Camaras.clave(ctx, g.id) ?: throw CamaraError("Falta la clave de $nombre: escríbela en el Moto.", clave = true)
                    val donde = Camara.buscar(g.id) ?: throw CamaraError("No encuentro la cámara $nombre en el wifi.")
                    val cuello = Camaras.cuello(g.id, ctx); val cam = Camara(donde.ip, g.id, clave, cuello = cuello); val freno = Freno(1_500_000)
                    cam.ver(alta, { v ->
                        if (aqui()) { camara = cam; viendo = g.id; decir(JSONObject().put("abierta", g.nombre).put("ancho", v.ancho).put("alto", v.alto).put("mueve", v.mueve).put("calibrada", cuello.sabe).put("posiciones", JSONArray(Camaras.posiciones(ctx, g.id).keys))) }
                    }) { q ->
                        if (freno.pasa(q.entero, canal?.bufferedAmount() ?: 0)) for (t in trozos(q)) if (!mandar(t, true)) break
                        aqui()
                    }
                } catch (e: CamaraError) {
                    Log.i("Aria", "camara para la app: ${e.message}")
                    if (aqui()) decir(JSONObject().put("error", e.message))
                } catch (e: Exception) { Log.w("Aria", "camara para la app", e); if (aqui()) decir(JSONObject().put("error", "El Moto no pudo pasar el video.")) }
                finally { Camaras.recordarCuello(ctx) }
            }
        }

        // ---------- avisos de WebRTC ----------
        override fun onDataChannel(c: DataChannel) { canal = c; c.registerObserver(this); if (c.state() == DataChannel.State.OPEN) onStateChange() }
        private var salude = false
        override fun onStateChange() {
            when (canal?.state()) {
                DataChannel.State.OPEN -> if (!salude) { salude = true; decir(JSONObject().put("camaras", JSONArray(Camaras.lista(ctx).map { it.nombre }))) }
                DataChannel.State.CLOSED -> cerrar()
                else -> {}
            }
        }
        override fun onMessage(b: DataChannel.Buffer) {
            visto = System.currentTimeMillis()
            if (b.binary) return
            val p = leerPide(ByteArray(b.data.remaining()).also { b.data.get(it) }.toString(Charsets.UTF_8)) ?: return
            p.ver?.let { ver(it, p.alta) }
            p.mover?.let { camara?.mover(it) }
            if (p.quieta) camara?.quieta()
            val cam = camara ?: return; val id = viendo; val c = Camaras.cuello(id, ctx)
            val lista = { decir(JSONObject().put("posiciones", JSONArray(Camaras.posiciones(ctx, id).keys)).put("calibrada", c.sabe)) }
            if (p.calibrar) cam.seguir(Cuello.CALIBRAR) { Log.i("Aria", "camara calibrada: ${c.maxX} x ${c.maxY} pasos"); Camaras.recordarCuello(ctx); lista() }
            p.guardar?.let { n -> val aqui = c.aqui(); if (aqui != null) { Camaras.ponerPosicion(ctx, id, n, aqui); lista() } else decir(JSONObject().put("falta", "calibrar")) }
            p.borrar?.let { Camaras.ponerPosicion(ctx, id, it, null); lista() }
            p.ir?.let { n ->
                val a = Camaras.posiciones(ctx, id).entries.firstOrNull { it.key.equals(n, true) }
                if (a == null) decir(JSONObject().put("aviso", "No tengo la posición $n.")) else if (!c.sabe) decir(JSONObject().put("falta", "calibrar"))
                else cam.seguir(c.ruta(a.value)) { decir(JSONObject().put("llego", a.key)) }
            }
        }
        override fun onBufferedAmountChange(antes: Long) {}
        override fun onIceConnectionChange(s: PeerConnection.IceConnectionState?) { if (s == PeerConnection.IceConnectionState.FAILED || s == PeerConnection.IceConnectionState.CLOSED) cerrar() }
        override fun onIceGatheringChange(s: PeerConnection.IceGatheringState?) { if (s == PeerConnection.IceGatheringState.COMPLETE) juntos.countDown() }
        override fun onSignalingChange(s: PeerConnection.SignalingState?) {}
        override fun onIceConnectionReceivingChange(si: Boolean) {}
        override fun onIceCandidate(c: IceCandidate?) {}
        override fun onIceCandidatesRemoved(c: Array<out IceCandidate>?) {}
        override fun onAddStream(s: MediaStream?) {}
        override fun onRemoveStream(s: MediaStream?) {}
        override fun onRenegotiationNeeded() {}
    }

    private class Paso(val alPoner: () -> Unit = {}, val alCrear: (SessionDescription) -> Unit = {}, val falla: () -> Unit) : SdpObserver {
        override fun onCreateSuccess(d: SessionDescription) = alCrear(d)
        override fun onSetSuccess() = alPoner()
        override fun onCreateFailure(e: String?) { Log.w("Aria", "camara: saludo $e"); falla() }
        override fun onSetFailure(e: String?) { Log.w("Aria", "camara: saludo $e"); falla() }
    }
}
