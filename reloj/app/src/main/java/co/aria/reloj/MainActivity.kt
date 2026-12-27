package co.aria.reloj

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.wear.tiles.TileService
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Aria en el reloj: solo el orbe, a pantalla completa. Lo tocas, hablas, y Aria (en la nube) te responde en voz alta.
 * Lo que dice sale como subtítulo abajo y se quita solo; mantener oprimido el orbe trae lo hablado hoy.
 * Si el reloj no está vinculado, muestra un código de 6 números para escribir en la app del celular
 * (Ajustes → Aria en el reloj).
 */
class MainActivity : Activity() {
    companion object {
        const val EXTRA_ESCUCHAR = "escuchar"
        private const val PEDIR_VOZ = 7
        private const val PEDIR_MICROFONO = 8
        private const val PEDIR_LUGAR = 18
        private const val PEDIR_SIEMPRE = 19
        private const val GRIS = 0xFF9CA3AF.toInt()
    }

    private val hilo = Executors.newSingleThreadExecutor()
    private val principal = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var ttsListo = false
    private var reconocedor: SpeechRecognizer? = null
    private var ocupado = false
    private var revisando: Runnable? = null

    private lateinit var scroll: ScrollView
    private lateinit var columna: LinearLayout
    private var vinculando = false
    private val quitar = Runnable { ocultar() }
    private lateinit var estado: TextView
    private lateinit var tu: TextView
    private lateinit var respuesta: TextView
    private lateinit var acciones: TextView
    private lateinit var orbe: OrbeView
    private var locutor: Locutor? = null
    private lateinit var secundario: Button

    // ---------- pantalla ----------
    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics).toInt()
    private fun texto(tam: Float, color: Int, negrilla: Boolean = false) = TextView(this).apply {
        setTextSize(TypedValue.COMPLEX_UNIT_SP, tam); setTextColor(color); gravity = Gravity.CENTER
        if (negrilla) typeface = Typeface.DEFAULT_BOLD
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(4f) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val ancho = resources.displayMetrics.widthPixels
        val margen = (ancho * 0.14f).toInt() // pantalla redonda
        columna = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
        }
        estado = texto(12f, GRIS)
        tu = texto(12f, GRIS).apply { visibility = View.GONE }
        respuesta = texto(15f, Color.WHITE).apply { visibility = View.GONE }
        acciones = texto(12f, Tema.p1(this@MainActivity)).apply { visibility = View.GONE }
        orbe = OrbeView(this).apply { contentDescription = "Hablar con Aria"; isClickable = true }
        secundario = Button(this).apply {
            background = GradientDrawable().apply { cornerRadius = dp(16f).toFloat(); setStroke(dp(1f), Tema.p1(this@MainActivity)); setColor(Color.TRANSPARENT) }
            setTextColor(Tema.p1(this@MainActivity)); setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f); isAllCaps = false
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40f)).apply { topMargin = dp(8f); gravity = Gravity.CENTER_HORIZONTAL }
            visibility = View.GONE
        }
        listOf(estado, tu, respuesta, acciones, secundario).forEach { columna.addView(it) }
        columna.setPadding(margen, dp(20f), margen, dp(34f))
        scroll = ScrollView(this).apply {
            isFocusable = true; isFocusableInTouchMode = true; visibility = View.GONE
            background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0x00000000, 0xE6000000.toInt(), Color.BLACK))
            addView(columna)
            setOnTouchListener { _, _ -> principal.removeCallbacks(quitar); principal.postDelayed(quitar, 12_000); false } // si lo estás leyendo, no se quita
        }
        setContentView(FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(orbe, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
            addView(scroll, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, (ancho * 0.52f).toInt(), Gravity.BOTTOM))
        })

        tts = TextToSpeech(this) { st ->
            if (st == TextToSpeech.SUCCESS) {
                val t = tts ?: return@TextToSpeech
                val r = t.setLanguage(Locale("es", "CO"))
                ttsListo = if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) t.setLanguage(Locale("es")) >= 0 else true
                if (ttsListo) locutor = Locutor(this, t,
                    nivel = { orbe.nivelObjetivo = it },
                    alEmpezar = { simulado -> orbe.modo = OrbeView.Modo.HABLANDO; orbe.simular = simulado },
                    alTerminar = { if (!ocupado) orbe.modo = OrbeView.Modo.REPOSO; ocultarEn(3500) },
                    voz = { Api.vozEscogida(applicationContext) }, pedir = { t, n -> Api.voz(applicationContext, t, n) })
            }
        }
        empezar(intent)
    }

    /** El color de la app: se pregunta al abrir y llega también con cada respuesta. */
    private fun ponerTema(tema: JSONObject?) {
        if (!Tema.guardar(this, tema)) return
        val c = Tema.p1(this)
        acciones.setTextColor(c); secundario.setTextColor(c)
        (secundario.background as? GradientDrawable)?.setStroke(dp(1f), c)
        orbe.retenir()
        TileService.getUpdater(this).requestUpdate(AriaTile::class.java)
    }
    private fun traerTema() {
        if (!Api.vinculado(this)) return
        hilo.execute {
            val r = try { Api.pedir(this, JSONObject().put("accion", "hoy"), 15) } catch (e: Exception) { null }
            principal.post { if (!isDestroyed) ponerTema(r?.json?.optJSONObject("tema")) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        empezar(intent)
    }

    private fun empezar(intent: Intent?) {
        if (!Api.vinculado(this)) { modoVincular(); return }
        modoHablar()
        if (intent?.getBooleanExtra(EXTRA_ESCUCHAR, false) == true) { intent.removeExtra(EXTRA_ESCUCHAR); escuchar() }
    }

    override fun onPause() {
        super.onPause()
        locutor?.parar()
        orbe.pausar()
    }

    override fun onResume() {
        super.onResume()
        orbe.reanudar()
        if (!ocupado) orbe.modo = OrbeView.Modo.REPOSO
        contarEstado()
        traerTema() // cada vez que miras a Aria, por si cambiaste el color en la app
    }

    /** Carga y lugar de este reloj, para "¿dónde está mi reloj?". El permiso del lugar se pide una sola vez. */
    private fun contarEstado() {
        if (!Api.vinculado(this)) return
        Contar.programar(this)
        val app = applicationContext
        Thread { Aparato.contar(app, "reloj", 300_000) }.start()
        if (Aparato.puedeUbicar(this) || Api.prefs(this).getBoolean("pidio_lugar", false) || intent?.getBooleanExtra(EXTRA_ESCUCHAR, false) == true || ocupado) return
        Api.prefs(this).edit().putBoolean("pidio_lugar", true).apply()
        requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), PEDIR_LUGAR)
    }

    override fun onDestroy() {
        revisando?.let { principal.removeCallbacks(it) }
        locutor?.parar()
        reconocedor?.destroy()
        tts?.shutdown()
        hilo.shutdownNow()
        super.onDestroy()
    }

    // ---------- vincular ----------
    private fun modoVincular() {
        vinculando = true
        principal.removeCallbacks(quitar)
        alto(FrameLayout.LayoutParams.MATCH_PARENT)
        tu.visibility = View.GONE; acciones.visibility = View.GONE; estado.visibility = View.VISIBLE
        respuesta.visibility = View.VISIBLE
        respuesta.text = "Pidiendo código…"
        estado.text = "Vincula este reloj"
        orbe.visibility = View.GONE
        secundario.visibility = View.VISIBLE
        secundario.text = "Nuevo código"
        secundario.setOnClickListener { pedirCodigo() }
        pedirCodigo()
    }

    private fun pedirCodigo() {
        revisando?.let { principal.removeCallbacks(it) }
        hilo.execute {
            val r = try { Api.pedir(this, JSONObject().put("accion", "pedir_codigo").put("nombre", android.os.Build.MODEL ?: "Galaxy Watch"), 20) } catch (e: Exception) { null }
            principal.post {
                when {
                    r == null -> respuesta.text = "Sin internet. Revisa la conexión del reloj y toca Nuevo código."
                    r.json.optBoolean("vinculado") -> { Api.ponerVinculado(this, true); listo() }
                    r.json.has("codigo") -> {
                        val c = r.json.getString("codigo")
                        respuesta.text = "${c.substring(0, 3)} ${c.substring(3)}"
                        respuesta.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
                        respuesta.typeface = Typeface.MONOSPACE
                        estado.text = "Escríbelo en Aria del celular:\nAjustes → Aria en el reloj\n(vence en 10 minutos)"
                        revisarVinculo(System.currentTimeMillis() + 10 * 60_000)
                    }
                    else -> respuesta.text = r.json.optString("error", "No pude pedir el código")
                }
            }
        }
    }

    // pregunta cada 4 segundos si ya escribiste el código en el celular
    private fun revisarVinculo(hasta: Long) {
        val tarea = object : Runnable {
            override fun run() {
                if (System.currentTimeMillis() > hasta) { respuesta.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f); respuesta.typeface = Typeface.DEFAULT; respuesta.text = "El código venció. Toca Nuevo código."; return }
                hilo.execute {
                    val r = try { Api.pedir(this@MainActivity, JSONObject().put("accion", "estado"), 15) } catch (e: Exception) { null }
                    principal.post {
                        if (r?.json?.optBoolean("vinculado") == true) { Api.ponerVinculado(this@MainActivity, true); listo() }
                        else principal.postDelayed(this, 4000)
                    }
                }
            }
        }
        revisando = tarea
        principal.postDelayed(tarea, 4000)
    }

    private fun listo() {
        revisando?.let { principal.removeCallbacks(it) }
        respuesta.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f); respuesta.typeface = Typeface.DEFAULT
        vibrar(longArrayOf(0, 60, 80, 60))
        modoHablar()
        tu.text = ""
        mostrar("Listo. Ya puedes hablarme desde el reloj.", null, decir = true)
    }

    // ---------- hablar ----------
    private fun modoHablar() {
        vinculando = false
        alto((resources.displayMetrics.widthPixels * 0.52f).toInt())
        secundario.visibility = View.GONE
        ocultar()
        orbe.visibility = View.VISIBLE
        orbe.modo = OrbeView.Modo.REPOSO
        orbe.setOnClickListener { if (!ocupado) escuchar() }
        orbe.setOnLongClickListener { if (!ocupado) verHoy(); true }
    }

    // ---------- subtítulo: aparece sobre el orbe y se quita solo ----------
    private fun alto(px: Int) {
        scroll.layoutParams = scroll.layoutParams.apply { height = px }
        val lleno = px == FrameLayout.LayoutParams.MATCH_PARENT
        columna.setPadding(columna.paddingLeft, dp(if (lleno) 40f else 20f), columna.paddingRight, dp(34f))
    }
    private fun ocultar() { if (!vinculando) scroll.visibility = View.GONE }
    private fun ocultarEn(ms: Long) { principal.removeCallbacks(quitar); if (!vinculando) principal.postDelayed(quitar, ms) }
    private fun subtitulo() {
        principal.removeCallbacks(quitar)
        scroll.visibility = View.VISIBLE
        scroll.requestFocus() // así el bisel o la corona del reloj desplaza el texto
        scroll.post { scroll.scrollTo(0, 0) }
    }
    /** Un aviso corto ("No te escuché"): se ve unos segundos y queda solo el orbe. */
    private fun aviso(t: String) {
        tu.visibility = View.GONE; respuesta.visibility = View.GONE; acciones.visibility = View.GONE
        estado.visibility = View.VISIBLE; estado.text = t
        subtitulo(); ocultarEn(4000)
    }

    private fun escuchar() {
        locutor?.parar() ?: tts?.stop()
        ocultar()
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Dime")
        }
        // la pantalla de dictado del reloj (Google o Samsung); si no hay, se escucha aquí mismo
        if (intent.resolveActivity(packageManager) != null) {
            try { startActivityForResult(intent, PEDIR_VOZ); return } catch (_: Exception) { }
        }
        escucharAqui()
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != PEDIR_VOZ) return
        val dicho = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim()
        if (resultCode == RESULT_OK && !dicho.isNullOrEmpty()) enviar(dicho)
        else { aviso("No te escuché. Toca el orbe y habla"); orbe.modo = OrbeView.Modo.REPOSO }
    }

    private fun escucharAqui() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { aviso("Este reloj no tiene dictado por voz"); return }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), PEDIR_MICROFONO); return
        }
        val r = reconocedor ?: SpeechRecognizer.createSpeechRecognizer(this).also { reconocedor = it }
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(p: Bundle?) { orbe.modo = OrbeView.Modo.ESCUCHANDO }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) { orbe.nivelObjetivo = ((v + 2f) / 12f).coerceIn(0f, 1f) }
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() { orbe.modo = OrbeView.Modo.PENSANDO }
            override fun onError(e: Int) { orbe.modo = OrbeView.Modo.REPOSO; aviso("No te escuché. Toca el orbe y habla") }
            override fun onResults(b: Bundle?) {
                orbe.modo = OrbeView.Modo.REPOSO
                val dicho = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim()
                if (!dicho.isNullOrEmpty()) enviar(dicho) else aviso("No te escuché. Toca el orbe y habla")
            }
            override fun onPartialResults(b: Bundle?) {
                b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { estado.visibility = View.GONE; respuesta.visibility = View.GONE; acciones.visibility = View.GONE; tu.visibility = View.VISIBLE; tu.text = it; subtitulo() }
            }
            override fun onEvent(t: Int, b: Bundle?) {}
        })
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        })
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == PEDIR_LUGAR && Aparato.puedeUbicar(this)) {
            if (!Aparato.siempre(this)) requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), PEDIR_SIEMPRE)
            val app = applicationContext
            Thread { Aparato.contar(app, "reloj") }.start()
        }
        if (requestCode == PEDIR_MICROFONO) {
            if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) escucharAqui()
            else aviso("Sin permiso del micrófono no te puedo escuchar")
        }
    }

    private fun enviar(dicho: String) {
        ocupado = true
        tu.text = "“$dicho”"
        ocultar() // mientras piensa, solo el orbe girando
        orbe.modo = OrbeView.Modo.PENSANDO
        hilo.execute {
            val r = try { Api.pedir(this, JSONObject().put("accion", "hablar").put("texto", dicho)) } catch (e: Exception) { null }
            principal.post {
                ocupado = false; orbe.modo = OrbeView.Modo.REPOSO
                ponerTema(r?.json?.optJSONObject("tema"))
                when {
                    r == null -> { mostrar("No me pude conectar. Revisa el internet del reloj o del celular.", null); vibrar(longArrayOf(0, 200)) }
                    r.codigo == 401 && !r.json.optBoolean("vinculado", true) -> { Api.ponerVinculado(this, false); modoVincular() }
                    r.json.has("texto") -> { mostrar(r.json.getString("texto"), r.json.optJSONArray("acciones"), decir = true, quien = quienContesto(r.json)); vibrar(longArrayOf(0, 40)) }
                    else -> { mostrar(r.json.optString("error", "Algo falló"), r.json.optJSONArray("acciones")); vibrar(longArrayOf(0, 200)) }
                }
            }
        }
    }

    private fun mostrar(texto: String, lista: org.json.JSONArray?, decir: Boolean = false, quien: String? = null) {
        estado.visibility = if (quien != null) View.VISIBLE else View.GONE
        estado.text = quien.orEmpty() // quién contestó
        tu.visibility = if (tu.text.isNullOrEmpty()) View.GONE else View.VISIBLE
        respuesta.visibility = View.VISIBLE
        respuesta.text = texto
        val hechos = (0 until (lista?.length() ?: 0)).mapNotNull { lista?.optJSONObject(it) }.map { "✓ ${it.optString("titulo")}\n${it.optString("detalle")}" }
        acciones.visibility = if (hechos.isEmpty()) View.GONE else View.VISIBLE
        acciones.text = hechos.joinToString("\n\n")
        subtitulo()
        ocultarEn(8_000L + texto.length * 90L) // de respaldo, por si no habla; al terminar de hablar se quita antes
        if (decir && ttsListo) locutor?.decir(texto) ?: tts?.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "aria")
    }

    private fun verHoy() {
        vibrar(longArrayOf(0, 30)); orbe.modo = OrbeView.Modo.PENSANDO; tu.text = ""
        hilo.execute {
            val r = try { Api.pedir(this, JSONObject().put("accion", "hoy"), 20) } catch (e: Exception) { null }
            principal.post {
                if (!ocupado) orbe.modo = OrbeView.Modo.REPOSO
                val vista = r?.json?.optJSONArray("vista")
                if (vista == null || vista.length() == 0) { mostrar(r?.json?.optString("error")?.takeIf { it.isNotEmpty() } ?: "Hoy no hemos hablado desde el reloj.", null); return@post }
                val lineas = (0 until vista.length()).map { vista.getJSONObject(it) }.joinToString("\n\n") {
                    when (it.optString("de")) { "yo" -> "Tú: ${it.optString("texto")}"; "accion" -> "✓ ${it.optString("texto")}"; else -> it.optString("texto") }
                }
                mostrar(lineas, null)
            }
        }
    }

    private fun vibrar(patron: LongArray) {
        try { (getSystemService(VIBRATOR_SERVICE) as? Vibrator)?.vibrate(VibrationEffect.createWaveform(patron, -1)) } catch (_: Exception) { }
    }
}
