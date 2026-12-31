package co.aria.widget

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.media.MediaCodec
import android.media.MediaFormat
import android.os.Bundle
import android.text.InputType
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.concurrent.thread

/** La cámara de la casa en el celular del PhoneBox: aquí Juan escribe la clave una vez y ve si funciona. */
class CamaraActivity : Activity(), SurfaceHolder.Callback {
    private lateinit var vista: SurfaceView
    private lateinit var texto: TextView
    private lateinit var nombre: EditText
    private lateinit var campo: EditText
    private lateinit var cuales: LinearLayout
    private var nueva: Int? = null
    private lateinit var boton: Button
    private lateinit var flechas: LinearLayout
    @Volatile private var camara: Lector? = null
    private var sinClave = false // las nuevas pueden no tener
    @Volatile private var turno = 0
    @Volatile private var lista = false

    override fun onCreate(estado: Bundle?) {
        super.onCreate(estado)
        // ni la clave ni lo que ve la cámara salen en capturas de pantalla
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val dp = resources.displayMetrics.density; val m = (20 * dp).toInt()
        vista = SurfaceView(this).apply { holder.addCallback(this@CamaraActivity) }
        texto = TextView(this).apply { textSize = 15f; gravity = Gravity.CENTER; setTextColor(Tema.texto(this@CamaraActivity)); typeface = Typeface.MONOSPACE }
        campo = EditText(this).apply {
            hint = "Clave de la cámara"; setTextColor(Color.WHITE); setHintTextColor(Color.GRAY)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
        }
        nombre = EditText(this).apply { hint = "Nombre: Sala, Pasillo, Afuera…"; setTextColor(Color.WHITE); setHintTextColor(Color.GRAY); inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES }
        cuales = LinearLayout(this).apply { gravity = Gravity.CENTER }
        boton = Button(this).apply { isAllCaps = false; textSize = 16f; text = "Guardar y ver"; setOnClickListener { tocar() } }
        flechas = LinearLayout(this).apply {
            gravity = Gravity.CENTER; visibility = View.GONE
            for ((l, t) in listOf(Lado.IZQUIERDA to "◀", Lado.ARRIBA to "▲", Lado.ABAJO to "▼", Lado.DERECHA to "▶")) addView(flecha(l, t), LinearLayout.LayoutParams(0, (64 * dp).toInt(), 1f))
        }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setBackgroundColor(Tema.fondo(this@CamaraActivity)); setPadding(m, m, m, m)
            addView(cuales, LinearLayout.LayoutParams(-1, -2))
            addView(FrameLayout(context).apply { addView(vista, FrameLayout.LayoutParams(-1, -1)) }, LinearLayout.LayoutParams(-1, 0, 1f))
            addView(flechas, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m / 2 })
            addView(texto, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m })
            addView(nombre, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m / 2 })
            addView(campo, LinearLayout.LayoutParams(-1, -2).apply { topMargin = m / 2 })
            addView(boton, LinearLayout.LayoutParams(-1, (52 * dp).toInt()).apply { topMargin = m / 2 })
        })
        formulario(false); elegir()
    }

    /** Los botones de arriba: una por cámara y "Agregar". */
    private fun elegir() = runOnUiThread {
        cuales.removeAllViews()
        val dp = resources.displayMetrics.density
        for (c in Camaras.lista(this)) cuales.addView(Button(this).apply { isAllCaps = false; text = c.nombre; setOnClickListener { empezar(c) }; setOnLongClickListener { cambiar(c); true } })
        cuales.addView(Button(this).apply { isAllCaps = false; text = "+ Agregar"; setOnClickListener { agregar() } }, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = (6 * dp).toInt() })
    }

    private fun formulario(si: Boolean) { for (x in listOf(nombre, campo, boton)) x.visibility = if (si) View.VISIBLE else View.GONE; if (!si) nueva = null }
    private fun pedir(id: Int, n: String, t: String, sin: Boolean = false) { turno++; nueva = id; sinClave = sin; nombre.setText(n); campo.text.clear(); formulario(true); texto.text = t }
    private fun cambiar(c: Camaras.Una) = pedir(c.id, c.nombre, "Cambia el nombre o la clave de ${c.nombre}. Si dejas la clave vacía, sigue la que tenía.")
    private fun agregar() {
        val mio = ++turno; formulario(false); texto.text = "Buscando cámaras en el wifi…"
        thread {
            val hay = Camara.buscarTodas(); val otra = hay.firstOrNull { h -> Camaras.lista(this).none { it.id == h.id } }
            runOnUiThread {
                if (mio != turno) return@runOnUiThread
                if (otra == null) texto.text = if (hay.isEmpty()) "No veo ninguna cámara V380 en el wifi." else "Las cámaras que veo ya están agregadas."
                else if (otra.red) pedir(otra.id, "", "Encontré una cámara nueva. Ponle un nombre. Si en V380 Pro le pusiste clave para ONVIF, escríbela; si no, deja ese espacio vacío.", true)
                else pedir(otra.id, "", "Encontré una cámara nueva. Ponle un nombre y escribe la clave que tiene en V380 Pro. La clave queda cifrada en este celular.")
            }
        }
    }

    private fun tocar() {
        val id = nueva ?: return; val n = nombre.text.trim().toString()
        val tenia = Camaras.clave(this, id)
        val clave = campo.text.toString().ifEmpty { tenia ?: if (sinClave) "" else null }
        val falta = when { n.isEmpty() -> "Falta el nombre."; clave == null -> "Falta la clave."; Camaras.lista(this).any { it.id != id && it.nombre.equals(n, true) } -> "Ya hay una cámara con ese nombre."; else -> null }
        if (falta != null) { texto.text = falta; return }
        Camaras.poner(this, id, n, clave!!); campo.text.clear(); formulario(false); elegir()
        empezar(Camaras.Una(id, n))
    }

    /** Se mueve mientras se mantenga oprimida. */
    @SuppressLint("ClickableViewAccessibility")
    private fun flecha(l: Lado, t: String) = Button(this).apply {
        text = t; textSize = 22f
        val seguir = object : Runnable { override fun run() { camara?.mover(l); postDelayed(this, 300) } }
        setOnTouchListener { v, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { v.isPressed = true; seguir.run() }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { v.isPressed = false; v.removeCallbacks(seguir); camara?.quieta() }
            }
            true
        }
    }

    override fun surfaceCreated(h: SurfaceHolder) {
        lista = true
        val vieja = Api.prefs(this).contains("camara_clave")
        if (!vieja) { Camaras.lista(this).firstOrNull()?.let { empezar(it) } ?: run { texto.text = "Toca “Agregar” para poner tu primera cámara." }; return }
        thread { Camara.buscarTodas().singleOrNull()?.let { Camaras.pasarVieja(this, it.id) }; elegir(); Camaras.lista(this).firstOrNull()?.let { c -> runOnUiThread { empezar(c) } } }
    }
    override fun surfaceChanged(h: SurfaceHolder, f: Int, a: Int, b: Int) {}
    override fun surfaceDestroyed(h: SurfaceHolder) { lista = false; turno++ }

    private fun decir(mio: Int, t: String) = runOnUiThread { if (mio == turno) texto.text = t }

    private fun empezar(una: Camaras.Una) {
        val mio = ++turno
        formulario(false)
        thread(name = "camara") {
            var codec: MediaCodec? = null
            try {
                val clave = Camaras.clave(this, una.id) ?: throw CamaraError("No pude abrir la clave guardada.", clave = true)
                decir(mio, "Buscando ${una.nombre}…")
                val c = Camara.buscar(una.id) ?: throw CamaraError("No encuentro ${una.nombre} en el wifi.")
                lateinit var v: Video; var n = 0; var bytes = 0L; var desde = System.currentTimeMillis()
                val cam = lector(c, clave)
                cam.ver(true, { v = it; camara = cam; Log.i("Aria", "camara abierta, motor: ${it.mueve}"); runOnUiThread { if (mio == turno) flechas.visibility = if (it.mueve) View.VISIBLE else View.GONE } }) { q ->
                    if (mio != turno || !lista) return@ver false
                    val k = codec ?: MediaCodec.createDecoderByType(if (q.h265) "video/hevc" else "video/avc").also {
                        it.configure(MediaFormat.createVideoFormat(if (q.h265) "video/hevc" else "video/avc", v.ancho.coerceIn(160, 4096), v.alto.coerceIn(120, 4096)).apply { setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 2_000_000) }, vista.holder.surface, null, 0)
                        it.start(); codec = it
                    }
                    val i = k.dequeueInputBuffer(100_000)
                    if (i >= 0) { k.getInputBuffer(i)!!.put(q.datos); k.queueInputBuffer(i, 0, q.datos.size, q.ms * 1000, 0) }
                    val info = MediaCodec.BufferInfo()
                    while (true) { val o = k.dequeueOutputBuffer(info, 0); if (o >= 0) { k.releaseOutputBuffer(o, true); n++ } else if (o != MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) break }
                    bytes += q.datos.size
                    val van = System.currentTimeMillis() - desde
                    if (van >= 2_000) {
                        val t = "${v.ancho}×${v.alto} · ${if (q.h265) "H.265" else "H.264"} · ${n * 1000 / van} cuadros/s · ${bytes * 8 / van} kbps"
                        Log.i("Aria", "camara $t"); decir(mio, t); n = 0; bytes = 0; desde = System.currentTimeMillis()
                    }
                    true
                }
            } catch (e: CamaraError) {
                Log.i("Aria", "camara: ${e.message}")
                if (e.clave) runOnUiThread { if (mio == turno) pedir(una.id, una.nombre, e.message!!) } else decir(mio, e.message ?: "No pude ver la cámara.")
            } catch (e: Exception) {
                Log.w("Aria", "camara", e); decir(mio, "La cámara contestó, pero este celular no pudo mostrar el video.")
            } finally { if (mio == turno) camara = null; try { codec?.stop() } catch (_: Exception) {}; codec?.release() }
        }
    }
}
