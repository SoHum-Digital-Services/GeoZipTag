import java.awt.geom.AffineTransform;
import java.awt.geom.Point2D;
import java.lang.reflect.Method;

/**
 * Desktop check of PhotoMath (the stamp geometry in the Android app). Run from android/:
 *   javac -d /tmp/pmc app/src/main/java/com/geostampcam/mobile/PhotoMath.java tools/PhotoMathCheck.java && java -cp /tmp/pmc PhotoMathCheck
 * The reference turns the picture with java.awt transforms (rotate and flip, the way the EXIF orientations are defined),
 * which is independent of the table in PhotoMath.
 */
public class PhotoMathCheck {
    static int failures = 0;
    static void check(String what, boolean ok, String detail) {
        System.out.println((ok ? "PASS " : "FAIL ") + what + (detail.isEmpty() ? "" : " | " + detail));
        if (!ok) failures++;
    }
    static Class<?> math;
    static float[] call(String name, Class<?>[] types, Object... args) throws Exception {
        Method m = math.getDeclaredMethod(name, types); m.setAccessible(true);
        return (float[]) m.invoke(null, args);
    }

    /** The reference: how a stored picture is made upright for each EXIF orientation, as rotate / flip operations. */
    static AffineTransform reference(int o, double w, double h) {
        AffineTransform t = new AffineTransform();
        switch (o) {
            case 2: t.scale(-1, 1); break;
            case 3: t.rotate(Math.PI); break;
            case 4: t.rotate(Math.PI); t.scale(-1, 1); break;
            case 5: t.rotate(-Math.PI / 2); t.scale(-1, 1); break;   // EXIF: mirror left to right, then turn 270 degrees clockwise
            case 6: t.rotate(Math.PI / 2); break;
            case 7: t.rotate(Math.PI / 2); t.scale(-1, 1); break;    // EXIF: mirror left to right, then turn 90 degrees clockwise
            case 8: t.rotate(-Math.PI / 2); break;
            default: break;
        }
        // Java applies the last-added step first (so 'rotate; scale' means mirror, then rotate); the result has to sit in the positive quarter, so move it there.
        Point2D[] corners = {new Point2D.Double(0, 0), new Point2D.Double(w, 0), new Point2D.Double(0, h), new Point2D.Double(w, h)};
        double minX = 1e9, minY = 1e9;
        for (Point2D c : corners) { Point2D p = t.transform(c, null); minX = Math.min(minX, p.getX()); minY = Math.min(minY, p.getY()); }
        AffineTransform shift = AffineTransform.getTranslateInstance(-minX, -minY);
        shift.concatenate(t);
        return shift;
    }

    public static void main(String[] args) throws Exception {
        math = Class.forName("com.geostampcam.mobile.PhotoMath");
        int rawW = 40, rawH = 30;
        // 1. The orientation table against the reference, for every stored pixel.
        for (int o = 1; o <= 8; o++) {
            float[] m = call("orientation", new Class<?>[]{int.class, float.class, float.class}, o, (float) rawW, (float) rawH);
            AffineTransform ref = reference(o, rawW, rawH);
            double worst = 0;
            for (int y = 0; y <= rawH; y += 3) for (int x = 0; x <= rawW; x += 4) {
                Point2D want = ref.transform(new Point2D.Double(x, y), null);
                double gx = m[0] * x + m[1] * y + m[2], gy = m[3] * x + m[4] * y + m[5];
                worst = Math.max(worst, Math.max(Math.abs(gx - want.getX()), Math.abs(gy - want.getY())));
            }
            check("orientation " + o + " matches the reference", worst < 1e-3, "worst error " + worst);
        }
        // 2. The whole chain: decoded (down-sampled) pixel -> output pixel, for every orientation, with and without mirror.
        int sample = 4, bmpW = rawW / sample, bmpH = rawH / sample;   // 10 x 7.5 -> use rawH 32 for a whole number below
        rawH = 32; bmpH = rawH / sample;
        for (int o = 1; o <= 8; o++) for (int mirror = 0; mirror <= 1; mirror++) {
            boolean swap = o >= 5;
            double ow = swap ? rawH : rawW, oh = swap ? rawW : rawH;
            float cx = (float) (ow * 0.1), cy = (float) (oh * 0.2), cw = (float) (ow * 0.6), ch = (float) (oh * 0.5);
            int outW = 120, outH = 90;
            float[] m = call("toOutput", new Class<?>[]{int.class, int.class, int.class, int.class, int.class, float.class, float.class, float.class, float.class, int.class, int.class, boolean.class},
                    o, rawW, rawH, bmpW, bmpH, cx, cy, cw, ch, outW, outH, mirror == 1);
            AffineTransform ref = reference(o, rawW, rawH);
            double worst = 0;
            for (int v = 0; v <= bmpH; v++) for (int u = 0; u <= bmpW; u++) {
                Point2D raw = new Point2D.Double(u * (double) rawW / bmpW, v * (double) rawH / bmpH);
                Point2D up = ref.transform(raw, null);
                double ex = (up.getX() - cx) * outW / cw, ey = (up.getY() - cy) * outH / ch;
                if (mirror == 1) ex = outW - ex;
                double gx = m[0] * u + m[1] * v + m[2], gy = m[3] * u + m[4] * v + m[5];
                worst = Math.max(worst, Math.max(Math.abs(gx - ex), Math.abs(gy - ey)));
            }
            check("chain orientation " + o + (mirror == 1 ? " mirrored" : "") + " lands where the reference says", worst < 1e-3, "worst error " + worst);
        }
        // 3. The crop corners land on the output corners (upright picture, no mirror).
        float[] m = call("toOutput", new Class<?>[]{int.class, int.class, int.class, int.class, int.class, float.class, float.class, float.class, float.class, int.class, int.class, boolean.class},
                6, 3024, 4032, 3024, 4032, 0f, 0f, 4032f, 3024f, 1440, 1080, false);
        // orientation 6: the upright picture is 4032 x 3024; its top-left corner is the stored picture's bottom-left (0, 4032).
        double tlx = m[0] * 0 + m[1] * 4032 + m[2], tly = m[3] * 0 + m[4] * 4032 + m[5];
        check("a rotated 12 MP photo: the stored bottom-left becomes the output's top-left", Math.abs(tlx) < 1e-3 && Math.abs(tly) < 1e-3, tlx + "," + tly);
        // 4. Down-sampling.
        Method s = math.getDeclaredMethod("sampleSize", float.class, float.class, int.class, int.class); s.setAccessible(true);
        check("sample size for a 12 MP crop to 1440 wide is 2", (int) s.invoke(null, 3024f, 4032f, 1440, 1920) == 2, "");
        check("sample size when the output is as large as the crop is 1", (int) s.invoke(null, 3024f, 4032f, 3024, 4032) == 1, "");
        check("sample size for a 12 MP crop to 500 wide is 4", (int) s.invoke(null, 3024f, 4032f, 500, 667) == 4, "");
        System.out.println(failures == 0 ? "ALL PASS" : failures + " FAILED");
        System.exit(failures == 0 ? 0 : 1);
    }
}
