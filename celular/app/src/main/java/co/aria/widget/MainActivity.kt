package co.aria.widget

import android.Manifest
import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import kotlin.concurrent.thread

/**
 * La única pantalla de la app: vincula el widget con la cuenta de Juan.
 * Muestra un código de 6 números para escribir en Aria → Ajustes → Aria en el reloj y el widget,
 * y revisa cada 5 s si ya quedó. Después ofrece poner el widget en la pantalla de inicio.
 */
class MainActivity : Activity() {
    private val hilo = Handler(Looper.getMainLooper())
    private lateinit var fondo: LinearLayout
    private lateinit var titulo: TextView
    private lateinit var codigo: TextView
    private lateinit var texto: TextView
    private lateinit var boton: Button
    private lateinit var burbuja: Button
    private lateinit var aplausos: Button
    private lateinit var nombre: Button
    private lateinit var donde: Button
    private lateinit var camara: Button
    private var pidiendoPermiso = false
    private var revisando = false

    override fun onCreate(estado: Bundle?) {
        super.onCreate(estado)
        val dp = resources.displayMetrics.density
        titulo = TextView(this).apply { textSize = 14f; letterSpacing = 0.3f; typeface = Typeface.MONOSPACE; text = "ARIA" }
        codigo = TextView(this).apply { textSize = 44f; letterSpacing = 0.2f; typeface = Typeface.MONOSPACE; gravity = Gravity.CENTER }
        texto = TextView(this).apply { textSize = 16f; gravity = Gravity.CENTER }
        boton = Button(this).apply { isAllCaps = false; textSize = 16f }
        burbuja = Button(this).apply { isAllCaps = false; textSize = 16f; visibility = View.GONE; setOnClickListener { tocarBurbuja() } }
        aplausos = Button(this).apply { isAllCaps = false; textSize = 16f; visibility = View.GONE; setOnClickListener { tocarAplausos() } }
        nombre = Button(this).apply { isAllCaps = false; textSize = 16f; visibility = View.GONE; setOnClickListener { Api.prefs(this@MainActivity).edit().putBoolean("hola_aria", !Oido.conNombre(this@MainActivity)).apply(); pintarBurbuja() } }
        donde = Button(this).apply { isAllCaps = false; textSize = 16f; visibility = View.GONE; setOnClickListener { pedirLugar() } }
        camara = Button(this).apply { isAllCaps = false; textSize = 16f; visibility = View.GONE; text = "Cámara de la casa"; setOnClickListener { startActivity(Intent(this@MainActivity, CamaraActivity::class.java)) } }
        fondo = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding((28 * dp).toInt(), (28 * dp).toInt(), (28 * dp).toInt(), (28 * dp).toInt())
            addView(titulo)
            addView(codigo, LinearLayout.LayoutParams(-1, -2).apply { topMargin = (24 * dp).toInt() })
            addView(texto, LinearLayout.LayoutParams(-1, -2).apply { topMargin = (16 * dp).toInt() })
            addView(boton, LinearLayout.LayoutParams(-1, (52 * dp).toInt()).apply { topMargin = (28 * dp).toInt() })
            addView(burbuja, LinearLayout.LayoutParams(-1, (52 * dp).toInt()).apply { topMargin = (12 * dp).toInt() })
            for (b in listOf(aplausos, nombre, donde, camara)) addView(b, LinearLayout.LayoutParams(-1, (52 * dp).toInt()).apply { topMargin = (12 * dp).toInt() })
        }
        setContentView(fondo)
    }

    /** El color que Juan tenga puesto en la app, en toda la pantalla. */
    private fun colorear() {
        val dp = resources.displayMetrics.density
        fondo.setBackgroundColor(Tema.fondo(this))
        titulo.setTextColor(Tema.p1(this))
        codigo.setTextColor(Tema.claro(this))
        texto.setTextColor(Tema.texto(this))
        for (b in listOf(boton, burbuja, aplausos, nombre, donde, camara)) {
            b.setTextColor(Tema.claro(this))
            b.background = GradientDrawable().apply {
                cornerRadius = 14 * dp
                setColor((Tema.p1(this@MainActivity) and 0xFFFFFF) or 0x26000000)
                setStroke(dp.toInt().coerceAtLeast(1), Tema.p1(this@MainActivity))
            }
        }
    }

    override fun onResume() {
        super.onResume()
        colorear()
        if (Api.vinculado(this)) listo() else pedirCodigo()
        // volvió de los ajustes de Android con el permiso dado: se pone de una
        if (pidiendoPermiso) { pidiendoPermiso = false; if (Settings.canDrawOverlays(this)) { if (Api.esCasa(this)) tocarAplausos() else BurbujaServicio.prender(this) } }
        pintarBurbuja()
    }

    override fun onPause() {
        super.onPause()
        revisando = false
        hilo.removeCallbacksAndMessages(null)
    }

    // ---------- la burbuja sobre cualquier app ----------
    private fun pintarBurbuja() {
        burbuja.visibility = if (Api.vinculado(this) && !Api.esCasa(this)) View.VISIBLE else View.GONE
        burbuja.text = if (BurbujaServicio.puesta(this) && Settings.canDrawOverlays(this)) "Quitar la burbuja" else "Poner la burbuja en todas las apps"
        aplausos.visibility = if (Api.esCasa(this) && Api.vinculado(this)) View.VISIBLE else View.GONE
        aplausos.text = if (Oido.puesto(this) && Oido.permiso(this) && Settings.canDrawOverlays(this)) "Dejar de esperar aplausos" else "Que me escuche con dos aplausos"
        nombre.visibility = if (Api.esCasa(this) && Oido.puesto(this)) View.VISIBLE else View.GONE
        nombre.text = if (Oido.conNombre(this)) "Dejar de esperar “Hola Aria”" else "Que me escuche con “Hola Aria”"
        donde.visibility = if (Api.vinculado(this) && !Aparato.siempre(this)) View.VISIBLE else View.GONE
        camara.visibility = if (Api.esCasa(this) && Api.vinculado(this)) View.VISIBLE else View.GONE
        donde.text = "Decirle a Aria dónde está"
    }

    // ---------- dónde está este celular ----------
    private fun pedirLugar() {
        if (!Aparato.puedeUbicar(this)) requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), 10)
        else if (android.os.Build.VERSION.SDK_INT >= 29 && !Aparato.siempre(this)) {
            texto.text = "Ahora escoge “Permitir todo el tiempo”: así Aria lo sabe aunque la app esté cerrada."
            requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), 11)
        }
    }

    // ---------- dos aplausos (solo el celular del PhoneBox, que siempre está cargando) ----------
    private fun tocarAplausos() {
        if (!Settings.canDrawOverlays(this)) { pedirEncima(); return } // sin él, Android no deja que Aria aparezca sola
        if (!Oido.permiso(this)) { requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 9); return }
        ponerAplausos(!Oido.puesto(this))
    }
    private fun ponerAplausos(si: Boolean) {
        if (si) BurbujaServicio.prender(this) else BurbujaServicio.apagar(this)
        texto.text = if (si) "Listo. Aplaude dos veces y, después del pitido, háblame." else "Ya no espero aplausos."
        pintarBurbuja()
    }
    override fun onRequestPermissionsResult(codigo: Int, permisos: Array<out String>, r: IntArray) {
        super.onRequestPermissionsResult(codigo, permisos, r)
        if (codigo == 10 && Aparato.puedeUbicar(this)) pedirLugar()
        if (codigo == 10 || codigo == 11) { pintarBurbuja(); if (Aparato.puedeUbicar(this)) thread { Aparato.contar(this, Api.aparato(this)) } }
        if (codigo == 9) { if (Oido.permiso(this)) ponerAplausos(true) else texto.text = "Sin el permiso del micrófono no puedo oír los aplausos." }
    }

    private fun pedirEncima() {
        pidiendoPermiso = true
        texto.text = "Prende el permiso de Aria Widget y vuelve aquí."
        startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
    }

    private fun tocarBurbuja() {
        if (!Settings.canDrawOverlays(this)) { pedirEncima(); return }
        if (BurbujaServicio.puesta(this)) BurbujaServicio.apagar(this) else BurbujaServicio.prender(this)
        pintarBurbuja()
    }

    private fun pedirCodigo() {
        codigo.text = "······"
        texto.text = "Pidiendo un código…"
        boton.text = "Pedir otro código"
        boton.setOnClickListener { pedirCodigo() }
        thread {
            val r = try { Api.pedir(this, JSONObject().put("accion", "pedir_codigo").put("nombre", Api.nombre(this))) } catch (e: Exception) { null }
            runOnUiThread {
                when {
                    r == null -> { codigo.text = ""; texto.text = "Sin conexión. Revisa el internet y toca el botón." }
                    r.json.optBoolean("vinculado") -> { Api.ponerVinculado(this, true); listo() }
                    r.json.has("codigo") -> {
                        val c = r.json.getString("codigo")
                        codigo.text = c.substring(0, 3) + " " + c.substring(3)
                        texto.text = "En Aria, ve a Ajustes → Aria en el reloj y el widget, y escribe este código. Vence en 10 minutos."
                        revisando = true
                        revisar()
                    }
                    else -> { codigo.text = ""; texto.text = r.json.optString("error", "No pude pedir el código") }
                }
            }
        }
    }

    /** Cada 5 s pregunta si ya se vinculó (el resumen deja de dar 401). */
    private fun revisar() {
        hilo.postDelayed({
            if (!revisando) return@postDelayed
            thread {
                val r = try { Api.pedir(this, JSONObject().put("accion", "resumen")) } catch (e: Exception) { null }
                runOnUiThread {
                    if (r?.codigo == 200) {
                        Api.prefs(this).edit().putString("ultimo", r.json.toString()).putLong("traido", System.currentTimeMillis()).apply()
                        Api.ponerVinculado(this, true)
                        listo()
                    } else revisar()
                }
            }
        }, 5_000)
    }

    private fun listo() {
        revisando = false
        AriaWidget.segunCelular(this)
        AriaWidget.pintar(this)
        Actualizar.programar(this)
        Actualizar.ahora(this)
        codigo.text = "✓"
        pintarBurbuja()
        val manager = getSystemService(AppWidgetManager::class.java)
        val puestos = manager.getAppWidgetIds(ComponentName(this, AriaWidget::class.java)).isNotEmpty()
        if (puestos || Api.esCasa(this)) {
            texto.text = if (Api.esCasa(this)) "Listo. Este celular ya está vinculado." else "Listo. El widget ya está en tu pantalla de inicio."
            boton.text = "Cerrar"
            boton.setOnClickListener { finish() }
        } else {
            texto.text = "Listo. Ahora pon el widget en tu pantalla de inicio."
            boton.text = "Poner el widget"
            boton.setOnClickListener {
                if (manager.isRequestPinAppWidgetSupported) manager.requestPinAppWidget(ComponentName(this, AriaWidget::class.java), null, null)
                else texto.text = "Deja presionada la pantalla de inicio → Widgets → Aria Widget."
            }
        }
    }
}
