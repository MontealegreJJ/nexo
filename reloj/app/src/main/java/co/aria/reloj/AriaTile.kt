package co.aria.reloj

import android.graphics.Bitmap
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.concurrent.thread

/**
 * Mosaico de Aria: el orbe, en el color de la app, sobre negro. Tocarlo abre Aria ya escuchando.
 * Un mosaico no puede dibujar: el orbe va como imagen PNG hecha con [OrbePintor].
 */
class AriaTile : TileService() {
    private companion object {
        const val ORBE = "orbe"
        const val LADO = 400 // píxeles
        const val CADA = 30 * 60_000L
    }

    /** Cambia con el color: así el reloj sabe que tiene que volver a pedir la imagen. */
    private fun version() = "2-" + Integer.toHexString(Tema.p1(this)) + Integer.toHexString(Tema.p2(this))

    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> {
        revisarTema()
        val abrir = ActionBuilders.LaunchAction.Builder()
            .setAndroidActivity(
                ActionBuilders.AndroidActivity.Builder()
                    .setPackageName(packageName)
                    .setClassName(MainActivity::class.java.name)
                    .addKeyToExtraMapping(MainActivity.EXTRA_ESCUCHAR, ActionBuilders.AndroidBooleanExtra.Builder().setValue(true).build())
                    .build()
            ).build()

        val orbe = LayoutElementBuilders.Image.Builder()
            .setResourceId(ORBE)
            .setWidth(expand()).setHeight(expand())
            .setContentScaleMode(LayoutElementBuilders.CONTENT_SCALE_MODE_FIT)
            .build()

        val nombre = LayoutElementBuilders.Column.Builder()
            .setWidth(expand()).setHeight(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .addContent(LayoutElementBuilders.Spacer.Builder().setHeight(dp(12f)).build())
            .addContent(
                LayoutElementBuilders.Text.Builder().setText("A R I A")
                    .setFontStyle(LayoutElementBuilders.FontStyle.Builder().setSize(sp(11f)).setColor(argb(Tema.p1(this))).setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD).build())
                    .build()
            ).build()

        val raiz = LayoutElementBuilders.Box.Builder()
            .setWidth(expand()).setHeight(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setClickable(ModifiersBuilders.Clickable.Builder().setId("hablar").setOnClick(abrir).build())
                    .setSemantics(ModifiersBuilders.Semantics.Builder().setContentDescription("Hablarle a Aria").build())
                    .build()
            )
            .addContent(orbe)
            .addContent(nombre)
            .build()

        return Futures.immediateFuture(
            TileBuilders.Tile.Builder()
                .setResourcesVersion(version())
                .setFreshnessIntervalMillis(CADA)
                .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(raiz))
                .build()
        )
    }

    /** Pregunta el color cada media hora como mucho; si cambió, el mosaico se vuelve a pedir. */
    private fun revisarTema() {
        val app = applicationContext
        val p = Api.prefs(app)
        if (!Api.vinculado(app) || System.currentTimeMillis() - p.getLong("tema_t", 0) < CADA - 60_000) return
        p.edit().putLong("tema_t", System.currentTimeMillis()).apply()
        thread {
            val r = try { Api.pedir(app, JSONObject().put("accion", "hoy"), 15) } catch (e: Exception) { null }
            if (Tema.guardar(app, r?.json?.optJSONObject("tema"))) getUpdater(app).requestUpdate(AriaTile::class.java)
        }
    }

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> {
        val png = ByteArrayOutputStream().also { OrbePintor(Tema.p1(this), Tema.p2(this)).imagen(LADO).compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        val imagen = ResourceBuilders.ImageResource.Builder()
            .setInlineResource(ResourceBuilders.InlineImageResource.Builder().setData(png).setWidthPx(LADO).setHeightPx(LADO).setFormat(ResourceBuilders.IMAGE_FORMAT_UNDEFINED).build())
            .build()
        return Futures.immediateFuture(ResourceBuilders.Resources.Builder().setVersion(version()).addIdToImageMapping(ORBE, imagen).build())
    }
}
