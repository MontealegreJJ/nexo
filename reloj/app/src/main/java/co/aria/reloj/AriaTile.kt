package co.aria.reloj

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

/** Mosaico "Hablar con Aria": un botón dorado que abre Aria ya escuchando. */
class AriaTile : TileService() {
    private val version = "1"

    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> {
        val abrir = ActionBuilders.LaunchAction.Builder()
            .setAndroidActivity(
                ActionBuilders.AndroidActivity.Builder()
                    .setPackageName(packageName)
                    .setClassName(MainActivity::class.java.name)
                    .addKeyToExtraMapping(MainActivity.EXTRA_ESCUCHAR, ActionBuilders.AndroidBooleanExtra.Builder().setValue(true).build())
                    .build()
            ).build()

        val texto = LayoutElementBuilders.Text.Builder()
            .setText("Hablar\ncon Aria")
            .setMaxLines(2)
            .setFontStyle(LayoutElementBuilders.FontStyle.Builder().setSize(sp(15f)).setColor(argb(0xFF000000.toInt())).setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD).build())
            .build()

        val boton = LayoutElementBuilders.Box.Builder()
            .setWidth(dp(112f)).setHeight(dp(112f))
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setClickable(ModifiersBuilders.Clickable.Builder().setId("hablar").setOnClick(abrir).build())
                    .setBackground(
                        ModifiersBuilders.Background.Builder()
                            .setColor(argb(0xFFF59E0B.toInt()))
                            .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(56f)).build())
                            .build()
                    ).build()
            )
            .addContent(texto)
            .build()

        val raiz = LayoutElementBuilders.Box.Builder()
            .setWidth(expand()).setHeight(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            .addContent(boton)
            .build()

        val tile = TileBuilders.Tile.Builder()
            .setResourcesVersion(version)
            .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(raiz))
            .build()
        return Futures.immediateFuture(tile)
    }

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        Futures.immediateFuture(ResourceBuilders.Resources.Builder().setVersion(version).build())
}
