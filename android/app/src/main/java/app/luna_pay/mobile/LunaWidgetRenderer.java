package app.luna_pay.mobile;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;

/**
 * Dibuja el widget de Luna completo (fondo, círculo de luz, Luna, textos y
 * píldora de avance) en UNA imagen. Así Luna queda recortada por el borde, las
 * fuentes de la app (Bricolage Grotesque + DM Sans) se ven igual en cualquier
 * lanzador y el diseño no depende de lo que permita RemoteViews.
 *
 * Diseño aprobado en mockup (3 dic 2026, dirección «Escena»): color sólido por
 * estado, título grande, Luna asomándose por la esquina. Hay tres composiciones
 * según la forma que le dé el lanzador: ancho (4×2), cuadrado (2×2) y vertical
 * (el que aparece en horizontal). Todas las medidas están en dp del mockup.
 */
final class LunaWidgetRenderer {
    static final int WIDE = 0, SQUARE = 1, TALL = 2;

    private static Typeface display, body, bodyBold;

    private LunaWidgetRenderer() {}

    /** Forma según el tamaño real que da el lanzador. */
    static int modeFor(int wDp, int hDp) {
        float ratio = (float) wDp / Math.max(1, hDp);
        if (ratio >= 1.6f) return WIDE;
        if (ratio <= 0.75f) return TALL;
        return SQUARE;
    }

    static Bitmap render(Context c, Context lc, LunaWidgetState s, int wDp, int hDp) {
        loadFonts(c);
        float density = c.getResources().getDisplayMetrics().density;
        int mode = modeFor(wDp, hDp);

        // Tamaño de la imagen en píxeles, con tope para no pasarse de memoria
        // (RemoteViews limita el tamaño de las imágenes que viajan al lanzador).
        float pxPerDp = density;
        long maxPixels = 1_300_000L;
        while ((long) (wDp * pxPerDp) * (long) (hDp * pxPerDp) > maxPixels && pxPerDp > 1f) pxPerDp *= 0.9f;
        int wPx = Math.max(1, Math.round(wDp * pxPerDp));
        int hPx = Math.max(1, Math.round(hDp * pxPerDp));

        // Factor de escala del diseño: el mockup mide 360×160 (ancho), 160×160
        // (cuadrado) y 160×330 (vertical); si el widget es más grande, todo crece.
        float baseW = mode == WIDE ? 360f : 160f;
        float baseH = mode == WIDE ? 160f : mode == SQUARE ? 160f : 330f;
        float f = Math.max(0.7f, Math.min(1.45f, Math.min(wDp / baseW, hDp / baseH)));
        float u = pxPerDp * f;                // px por «dp del mockup»
        float W = wPx / u, H = hPx / u;       // tamaño del lienzo en dp del mockup

        Palette p = Palette.of(c, s);
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        cv.scale(u, u);

        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        float radius = mode == WIDE ? 28f : mode == SQUARE ? 26f : 28f;
        // Fondo sólido
        fill.setColor(p.bg);
        cv.drawRect(0, 0, W, H, fill);

        // Círculo de luz
        fill.setColor(p.spot);
        // Centro = borde del círculo + radio (medidas del mockup: ancho 240 px
        // right -70 / bottom -110; cuadrado 150 px right -50 / bottom -60;
        // vertical 260 px left -50 / bottom -110).
        float sr, scx, scy;
        if (mode == WIDE)        { sr = 120f; scx = W - 170f + 120f; scy = H - 130f + 120f; }
        else if (mode == SQUARE) { sr = 75f;  scx = W - 100f + 75f;  scy = H - 90f + 75f; }
        else                     { sr = 130f; scx = -50f + 130f;     scy = H - 150f + 130f; }
        cv.drawCircle(scx, scy, sr, fill);

        drawLuna(c, cv, s, mode, W, H);
        drawTexts(lc, cv, s, mode, W, H, p);

        // Esquinas redondeadas con borde suave: se borra lo que queda fuera del rectángulo.
        Path outside = new Path();
        outside.addRoundRect(new RectF(0, 0, W, H), radius, radius, Path.Direction.CW);
        outside.setFillType(Path.FillType.INVERSE_EVEN_ODD);
        Paint erase = new Paint(Paint.ANTI_ALIAS_FLAG);
        erase.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
        cv.drawPath(outside, erase);
        return bmp;
    }

    // ── Luna ────────────────────────────────────────────────────────────
    private static boolean isHorizontalPose(String key) {
        return LunaWidgetState.SLEEPING.equals(key) || LunaWidgetState.AWAY.equals(key) || LunaWidgetState.DUSTY.equals(key);
    }

    private static int imageFor(String key) {
        switch (key) {
            case LunaWidgetState.HAPPY:       return R.drawable.luna_happy;
            case LunaWidgetState.ATTENTIVE:   return R.drawable.luna_attentive;
            case LunaWidgetState.WORRIED:     return R.drawable.luna_worried;
            case LunaWidgetState.CELEBRATING: return R.drawable.luna_celebrating;
            case LunaWidgetState.SLEEPING:    return R.drawable.luna_sleeping;
            case LunaWidgetState.DUSTY:       return R.drawable.luna_dusty;
            case LunaWidgetState.AWAY:        return R.drawable.luna_away;
            default:                          return R.drawable.luna_waving;
        }
    }

    private static void drawLuna(Context c, Canvas cv, LunaWidgetState s, int mode, float W, float H) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inScaled = false;
        Bitmap img = BitmapFactory.decodeResource(c.getResources(), imageFor(s.key), o);
        if (img == null) return;
        float ar = (float) img.getWidth() / img.getHeight();

        float w, h, right, bottom; // bottom negativo = la imagen sale por abajo
        if (isHorizontalPose(s.key)) {
            // Dormida / te extraña / salió a pasear: se ve completa, sin recortes.
            w = mode == WIDE ? 150f : mode == SQUARE ? 112f : 140f;
            h = w / ar;
            right = mode == SQUARE ? 8f : 10f;
            bottom = mode == SQUARE ? 8f : 10f;
        } else {
            h = mode == WIDE ? 172f : mode == SQUARE ? 104f : 150f;
            w = h * ar;
            right = mode == WIDE ? 4f : mode == SQUARE ? 0f : 8f;
            bottom = mode == WIDE ? -50f : mode == SQUARE ? -20f : -34f;
        }
        float left = W - right - w;
        float top = H - bottom - h;
        Paint pt = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        cv.drawBitmap(img, null, new RectF(left, top, left + w, top + h), pt);
        img.recycle();
    }

    // ── Textos y píldora ─────────────────────────────────────────────────
    private static void drawTexts(Context lc, Canvas cv, LunaWidgetState s, int mode, float W, float H, Palette p) {
        String title = LunaWidgetProvider.titleFor(lc, s);
        String sub = LunaWidgetProvider.subFor(lc, s);
        String label = lc.getString(R.string.luna_widget_label);

        float left, top, width, titleSize, titleTop, subTop;
        int titleLines;
        boolean showSub, subOneLine;
        if (mode == WIDE) {
            left = 20f; top = 14f;
            width = isHorizontalPose(s.key) ? 176f : 196f;
            titleSize = 25f; titleTop = 3f; subTop = 4f; titleLines = 2; showSub = true; subOneLine = true;
        } else if (mode == SQUARE) {
            left = 14f; top = 12f; width = Math.max(60f, W - 14f - 10f);
            titleSize = 22f; titleTop = 4f; subTop = 6f; titleLines = 3; showSub = false; subOneLine = false;
        } else {
            left = 16f; top = 16f; width = Math.max(60f, W - 16f - 12f);
            titleSize = 22f; titleTop = 5f; subTop = 6f; titleLines = 3; showSub = true; subOneLine = false;
        }

        float y = top;
        TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);

        // Etiqueta «LunaPay»
        tp.setTypeface(bodyBold); tp.setTextSize(11f); tp.setColor(p.text); tp.setAlpha(204);
        StaticLayout l1 = layout(label, tp, width, 1, 1f);
        y = drawLayout(cv, l1, left, y);

        // Título (Bricolage Grotesque)
        y += titleTop;
        tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        tp.setTypeface(display); tp.setTextSize(titleSize); tp.setColor(p.text);
        tp.setLetterSpacing(-0.02f);
        StaticLayout l2 = layout(title, tp, width, titleLines, 0.86f);
        y = drawLayout(cv, l2, left, y);

        // Línea de apoyo
        if (showSub && sub != null && !sub.isEmpty()) {
            y += subTop;
            tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            tp.setTypeface(body); tp.setTextSize(12.5f); tp.setColor(p.text); tp.setAlpha(224);
            drawLayout(cv, layout(sub, tp, width, subOneLine ? 1 : 3, 1.05f), left, y);
        }

        // Píldora de avance
        if (s.total > 0) {
            String txt = mode == SQUARE
                    ? s.done + "/" + s.total
                    : lc.getString(R.string.luna_progress, s.done, s.total);
            float ring = mode == SQUARE ? 26f : 34f;
            float pad = mode == SQUARE ? 3f : 4f;
            float txtSize = mode == SQUARE ? 11f : 12f;
            Paint pp = new Paint(Paint.ANTI_ALIAS_FLAG);
            TextPaint pt = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            pt.setTypeface(bodyBold); pt.setTextSize(txtSize); pt.setColor(p.pillText);
            float tw = pt.measureText(txt);
            float ph = ring + pad * 2f;
            float pw = pad + ring + (mode == SQUARE ? 6f : 7f) + tw + (mode == SQUARE ? 10f : 12f);
            float px = mode == WIDE ? 16f : mode == SQUARE ? 12f : 14f;
            float pyBottom = mode == WIDE ? 14f : mode == SQUARE ? 12f : 128f;
            float py = H - pyBottom - ph;

            pp.setColor(p.pillBg);
            cv.drawRoundRect(new RectF(px, py, px + pw, py + ph), ph / 2f, ph / 2f, pp);

            // Anillo (mismo trazo que LunaStrip.jsx)
            float cx = px + pad + ring / 2f, cy = py + ph / 2f;
            float sw = ring * 4.5f / 34f;
            float rr = ring * 13f / 34f;
            RectF oval = new RectF(cx - rr, cy - rr, cx + rr, cy + rr);
            pp.setStyle(Paint.Style.STROKE);
            pp.setStrokeWidth(sw);
            pp.setColor(p.ringTrack);
            cv.drawOval(oval, pp);
            float pct = Math.min(1f, (float) s.done / s.total);
            if (pct > 0f) {
                pp.setColor(p.ring);
                pp.setStrokeCap(Paint.Cap.ROUND);
                cv.drawArc(oval, -90f, 360f * pct, false, pp);
            }
            Paint.FontMetrics fm = pt.getFontMetrics();
            cv.drawText(txt, px + pad + ring + (mode == SQUARE ? 6f : 7f), cy - (fm.ascent + fm.descent) / 2f, pt);
        }
    }

    private static StaticLayout layout(String text, TextPaint tp, float width, int maxLines, float mult) {
        return StaticLayout.Builder.obtain(text, 0, text.length(), tp, Math.max(1, Math.round(width)))
                .setMaxLines(maxLines)
                .setEllipsize(TextUtils.TruncateAt.END)
                .setLineSpacing(0f, mult)
                .setIncludePad(false)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .build();
    }

    private static float drawLayout(Canvas cv, StaticLayout l, float x, float y) {
        cv.save();
        cv.translate(x, y);
        l.draw(cv);
        cv.restore();
        return y + l.getHeight();
    }

    private static synchronized void loadFonts(Context c) {
        if (display != null) return;
        try {
            display = Typeface.createFromAsset(c.getAssets(), "fonts/BricolageGrotesque-Bold.ttf");
            body = Typeface.createFromAsset(c.getAssets(), "fonts/DMSans-Regular.ttf");
            bodyBold = Typeface.createFromAsset(c.getAssets(), "fonts/DMSans-Bold.ttf");
        } catch (RuntimeException e) {
            // Sin las fuentes, el widget sigue funcionando con la del sistema.
            display = Typeface.DEFAULT_BOLD;
            body = Typeface.DEFAULT;
            bodyBold = Typeface.DEFAULT_BOLD;
        }
    }

    // ── Colores por estado (espejo de los tokens de index.css, ver colors.xml) ──
    private static final class Palette {
        int bg, spot, text, pillBg, pillText, ringTrack, ring;

        static Palette of(Context c, LunaWidgetState s) {
            Palette p = new Palette();
            boolean night = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                    == Configuration.UI_MODE_NIGHT_YES;
            int light = c.getColor(R.color.luna_a_light_text);
            int ink = c.getColor(R.color.luna_a_ink);
            float spotMix = 0.18f;
            switch (s.key) {
                case LunaWidgetState.ATTENTIVE:
                    p.bg = c.getColor(R.color.luna_a_warn); p.text = ink; spotMix = 0.72f; break;
                case LunaWidgetState.WORRIED:
                    p.bg = c.getColor(R.color.luna_a_danger); p.text = light; break;
                case LunaWidgetState.CELEBRATING:
                    p.bg = c.getColor(R.color.luna_a_paid); p.text = ink; spotMix = 0.28f; break;
                case LunaWidgetState.SLEEPING:
                    p.bg = c.getColor(R.color.luna_a_night); p.text = c.getColor(R.color.luna_night_text); spotMix = 0.08f; break;
                case LunaWidgetState.DUSTY:
                case LunaWidgetState.AWAY:
                    p.bg = c.getColor(R.color.luna_a_idle);
                    p.text = night ? c.getColor(R.color.luna_night_text) : ink;
                    spotMix = 0.28f; break;
                case LunaWidgetState.HAPPY:
                    p.bg = c.getColor(R.color.luna_a_deep); p.text = light; break;
                default: // waving
                    p.bg = c.getColor(R.color.luna_a_accent); p.text = light; break;
            }
            p.spot = mix(p.bg, Color.WHITE, spotMix);
            p.pillBg = light;
            p.pillText = c.getColor(R.color.luna_a_pill_text);
            p.ringTrack = c.getColor(R.color.luna_a_ring_track);
            p.ring = LunaWidgetState.SLEEPING.equals(s.key)
                    ? c.getColor(R.color.luna_night_accent)
                    : c.getColor(R.color.luna_a_ring);
            return p;
        }

        /** Mezcla sólida de `a` con `b` (b en `t`): equivale a color-mix(in srgb) de la app. */
        private static int mix(int a, int b, float t) {
            int r = Math.round(Color.red(a) * (1 - t) + Color.red(b) * t);
            int g = Math.round(Color.green(a) * (1 - t) + Color.green(b) * t);
            int bl = Math.round(Color.blue(a) * (1 - t) + Color.blue(b) * t);
            return Color.rgb(r, g, bl);
        }
    }
}
