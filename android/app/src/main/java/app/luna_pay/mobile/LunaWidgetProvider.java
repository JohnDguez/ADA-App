package app.luna_pay.mobile;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.widget.RemoteViews;

/**
 * Widget de Luna (pantalla de inicio de Android). Solo Personal; los espacios
 * compartidos tendrán su propio widget, sin mezclar datos.
 *
 * Se redibuja cuando: lo pide el sistema (cada ~30 min, ver
 * xml/luna_widget_info.xml), cambia la fecha/hora/zona del teléfono, se abre
 * la app (MainActivity.onResume), la app manda una foto nueva de los pagos
 * (LunaWidgetPlugin) o el usuario cambia el tamaño del widget / gira el
 * teléfono (onAppWidgetOptionsChanged). El estado se recalcula aquí, con
 * LunaWidgetState, sin ejecutar JS.
 *
 * Diseño (3 dic 2026, mockup «Escena»): toda la escena se dibuja en una
 * imagen (LunaWidgetRenderer) con tres composiciones: ancho, cuadrado y
 * vertical, según el tamaño real que da el lanzador. Tocarlo abre la app.
 */
public class LunaWidgetProvider extends AppWidgetProvider {

    private static final int DEFAULT_W_DP = 360;
    private static final int DEFAULT_H_DP = 160;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            manager.updateAppWidget(id, build(context, manager, id));
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, manager, appWidgetId, newOptions);
        manager.updateAppWidget(appWidgetId, build(context, manager, appWidgetId));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent != null ? intent.getAction() : null;
        if (Intent.ACTION_DATE_CHANGED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            refreshAll(context);
        }
    }

    /** Redibuja todos los widgets de Luna que haya en la pantalla de inicio. */
    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, LunaWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        for (int id : ids) {
            manager.updateAppWidget(id, build(context, manager, id));
        }
    }

    /** Tamaño actual del widget en dp (depende de si el teléfono está vertical u horizontal). */
    private static int[] sizeDp(Context context, AppWidgetManager manager, int id) {
        Bundle o = manager.getAppWidgetOptions(id);
        boolean land = context.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        int w = o != null ? o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) : 0;
        int h = o != null ? o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0) : 0;
        if (w <= 0 || h <= 0) { w = DEFAULT_W_DP; h = DEFAULT_H_DP; }
        return new int[]{w, h};
    }

    private static RemoteViews build(Context context, AppWidgetManager manager, int id) {
        LunaWidgetState s = LunaWidgetState.compute(
                LunaWidgetStore.loadSnapshot(context),
                LunaWidgetStore.lastOpen(context),
                System.currentTimeMillis());

        // Textos en el idioma de la app (no el del teléfono).
        Context lc = LunaWidgetStore.localized(context);

        int[] size = sizeDp(context, manager, id);
        Bitmap scene = LunaWidgetRenderer.render(context, lc, s, size[0], size[1]);

        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.luna_widget);
        v.setImageViewBitmap(R.id.luna_scene, scene);
        v.setContentDescription(R.id.luna_scene, describe(lc, s));

        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) {
            PendingIntent pi = PendingIntent.getActivity(context, 0, launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(R.id.luna_root, pi);
        }
        return v;
    }

    /** Texto para lectores de pantalla (la escena es una imagen). */
    private static String describe(Context lc, LunaWidgetState s) {
        StringBuilder b = new StringBuilder(titleFor(lc, s));
        String sub = subFor(lc, s);
        if (sub != null && !sub.isEmpty()) b.append(". ").append(sub);
        if (s.total > 0) b.append(". ").append(lc.getString(R.string.luna_progress, s.done, s.total));
        return b.toString();
    }

    // ── Textos (mismos del strip de la app, ver `luna.*` en es.json/en.json) ──
    private static String whenText(Context c, int days) {
        if (days <= 0) return c.getString(R.string.luna_when_today);
        if (days == 1) return c.getString(R.string.luna_when_tomorrow);
        return c.getResources().getQuantityString(R.plurals.luna_when_in_days, days, days);
    }

    static String titleFor(Context c, LunaWidgetState s) {
        switch (s.key) {
            case LunaWidgetState.HAPPY:
                return c.getString(R.string.luna_happy_title);
            case LunaWidgetState.ATTENTIVE:
                return c.getString(s.nextDays <= 0 ? R.string.luna_attentive_title_today : R.string.luna_attentive_title_tomorrow, s.nextName);
            case LunaWidgetState.WORRIED:
                return c.getResources().getQuantityString(R.plurals.luna_worried_title, s.overdueCount, s.overdueCount);
            case LunaWidgetState.CELEBRATING:
                return c.getString(R.string.luna_celebrating_title);
            case LunaWidgetState.SLEEPING:
                return c.getString(R.string.luna_sleeping_title);
            case LunaWidgetState.DUSTY:
                return c.getString(R.string.luna_dusty_title);
            case LunaWidgetState.AWAY:
                return c.getString(R.string.luna_away_title);
            default:
                return c.getString(R.string.luna_waving_title);
        }
    }

    static String subFor(Context c, LunaWidgetState s) {
        switch (s.key) {
            case LunaWidgetState.HAPPY:
                return c.getString(R.string.luna_next_payment, s.nextName, whenText(c, s.nextDays));
            case LunaWidgetState.ATTENTIVE:
                return s.moreThisWeek > 0
                        ? c.getResources().getQuantityString(R.plurals.luna_attentive_sub_more, s.moreThisWeek, s.moreThisWeek)
                        : c.getString(R.string.luna_attentive_sub_none);
            case LunaWidgetState.WORRIED:
                return c.getString(R.string.luna_worried_sub);
            case LunaWidgetState.CELEBRATING:
                return c.getString(R.string.luna_celebrating_sub);
            case LunaWidgetState.SLEEPING:
                return c.getString(R.string.luna_sleeping_sub, s.nextName, whenText(c, s.nextDays));
            case LunaWidgetState.DUSTY:
                return c.getResources().getQuantityString(R.plurals.luna_dusty_sub, s.idleDays, s.idleDays);
            case LunaWidgetState.AWAY:
                return c.getString(R.string.luna_away_sub);
            default:
                return c.getString(s.hasSnapshot ? R.string.luna_waving_sub : R.string.luna_waving_sub_open);
        }
    }
}
