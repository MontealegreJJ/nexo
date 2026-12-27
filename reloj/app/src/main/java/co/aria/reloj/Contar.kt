package co.aria.reloj

import android.content.Context
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/** Cada media hora el reloj le cuenta a Aria su carga y dónde está. */
class Contar(ctx: Context, p: WorkerParameters) : Worker(ctx, p) {
    override fun doWork(): Result { if (Api.vinculado(applicationContext)) Aparato.contar(applicationContext, "reloj"); return Result.success() }

    companion object {
        fun programar(ctx: Context) {
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("aria-estado", ExistingPeriodicWorkPolicy.KEEP, PeriodicWorkRequestBuilder<Contar>(30, TimeUnit.MINUTES).build())
        }
    }
}
