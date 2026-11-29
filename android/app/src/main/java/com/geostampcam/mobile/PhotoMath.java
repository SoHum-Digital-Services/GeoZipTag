package com.geostampcam.mobile;

/**
 * The geometry for putting the stamp on a camera photo in native code. Plain Java (no Android types), so it can be checked on a
 * desktop JVM: see android/tools/PhotoMathCheck.java.
 *
 * An affine map is six numbers {a, b, c, d, e, f}: x' = a*x + b*y + c, y' = d*x + e*y + f. They go straight into
 * android.graphics.Matrix.setValues({a, b, c, d, e, f, 0, 0, 1}).
 */
final class PhotoMath {
    private PhotoMath() {}

    /** True when the EXIF orientation turns the picture by a quarter turn, so its width and height swap. */
    static boolean swaps(int orientation) {
        return orientation >= 5 && orientation <= 8;
    }

    /** The map from the stored pixels (rawW x rawH) to the upright picture, for an EXIF orientation 1 to 8 (anything else: 1). */
    static float[] orientation(int orientation, float rawW, float rawH) {
        switch (orientation) {
            case 2: return new float[]{-1, 0, rawW, 0, 1, 0};          // mirrored left to right
            case 3: return new float[]{-1, 0, rawW, 0, -1, rawH};      // upside down
            case 4: return new float[]{1, 0, 0, 0, -1, rawH};          // mirrored top to bottom
            case 5: return new float[]{0, 1, 0, 1, 0, 0};              // transposed
            case 6: return new float[]{0, -1, rawH, 1, 0, 0};          // turn 90 degrees clockwise
            case 7: return new float[]{0, -1, rawH, -1, 0, rawW};      // transversed
            case 8: return new float[]{0, 1, 0, -1, 0, rawW};          // turn 270 degrees clockwise
            default: return new float[]{1, 0, 0, 0, 1, 0};
        }
    }

    /** The map that does "first, then second". */
    static float[] then(float[] first, float[] second) {
        return new float[]{
                second[0] * first[0] + second[1] * first[3], second[0] * first[1] + second[1] * first[4], second[0] * first[2] + second[1] * first[5] + second[2],
                second[3] * first[0] + second[4] * first[3], second[3] * first[1] + second[4] * first[4], second[3] * first[2] + second[4] * first[5] + second[5]};
    }

    /**
     * From a pixel of the decoded bitmap (bmpW x bmpH, a down-sampled copy of the stored rawW x rawH picture) to a pixel of the
     * output (outW x outH): undo the down-sampling, turn the picture upright, cut out the crop (cx, cy, cw, ch in upright pixels),
     * scale it to the output and, for a mirrored front camera, flip it left to right.
     */
    static float[] toOutput(int orientation, int rawW, int rawH, int bmpW, int bmpH,
                            float cx, float cy, float cw, float ch, int outW, int outH, boolean mirror) {
        float[] map = new float[]{(float) rawW / bmpW, 0, 0, 0, (float) rawH / bmpH, 0};
        map = then(map, orientation(orientation, rawW, rawH));
        map = then(map, new float[]{1, 0, -cx, 0, 1, -cy});
        map = then(map, new float[]{outW / cw, 0, 0, 0, outH / ch, 0});
        if (mirror) map = then(map, new float[]{-1, 0, outW, 0, 1, 0});
        return map;
    }

    /** The largest power-of-two down-sampling that still leaves the decoded crop at least as large as the output. */
    static int sampleSize(float cropW, float cropH, int outW, int outH) {
        float ratio = Math.min(cropW / Math.max(1, outW), cropH / Math.max(1, outH));
        int size = 1;
        while (size * 2 <= ratio) size *= 2;
        return size;
    }
}
