package co.aria.widget

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** Trae el resumen de la nube, lo guarda y repinta el widget. Corre cada 15 min (lo mínimo de Android) y cuando se pide. */
class Actualizar(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result {
        val ctx = applicationContext
        if (Api.vinculado(ctx)) { traer(ctx); withContext(Dispatchers.IO) { Aparato.contar(ctx, Api.aparato(ctx)) } }
        AriaWidget.pintar(ctx)
        return Result.success()   // sin reintentos: la próxima vuelta llega en 15 min
    }

    companion object {
        private const val PERIODICO = "aria-widget-periodico"
        private const val YA = "aria-widget-ya"

        /** Pide el resumen y lo deja guardado. Devuelve true si llegó bien. */
        suspend fun traer(ctx: Context): Boolean = withContext(Dispatchers.IO) {
            val p = Api.prefs(ctx)
            val r = try { Api.pedir(ctx, JSONObject().put("accion", "resumen")) } catch (e: Exception) { null }
            when {
                r == null || r.codigo >= 500 -> { p.edit().putBoolean("sin_conexion", true).apply(); false }
                r.codigo == 401 && !r.json.optBoolean("vinculado", true) -> { Api.ponerVinculado(ctx, false); false }
                r.codigo == 200 -> {
                    p.edit().putString("ultimo", r.json.toString()).putLong("traido", System.currentTimeMillis())
                        .putBoolean("sin_conexion", false).apply()
                    if (Tema.guardar(ctx, r.json.optJSONObject("resumen")?.optJSONObject("tema"))) BurbujaServicio.repintar(ctx)
                    true
                }
                else -> { p.edit().putBoolean("sin_conexion", true).apply(); false }
            }
        }

        fun programar(ctx: Context) {
            // Sin exigir internet: aunque no haya señal, el widget se repinta (el turno que ya pasó se quita,
            // "Datos de hace X h" avanza) y avisa "Sin conexión".
            val pedido = PeriodicWorkRequestBuilder<Actualizar>(15, TimeUnit.MINUTES).build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(PERIODICO, ExistingPeriodicWorkPolicy.UPDATE, pedido)
        }

        fun ahora(ctx: Context) {
            WorkManager.getInstance(ctx).enqueueUniqueWork(YA, ExistingWorkPolicy.REPLACE, OneTimeWorkRequestBuilder<Actualizar>().build())
        }

        fun cancelar(ctx: Context) = WorkManager.getInstance(ctx).cancelUniqueWork(PERIODICO)
    }
}
