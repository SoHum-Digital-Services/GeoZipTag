package com.geostampcam.mobile;

/**
 * The answers the Play Billing bridge gives the web page (docs/geoziptag-app/BILLING_BRIDGE.md). Plain Java with no
 * Android or Play types, so android/tools/BillingJsonCheck.java can test it on a desktop JVM. The response-code numbers
 * are Play Billing's BillingResponseCode values.
 */
final class BillingJson {
    static final String PRODUCT_ID = "remove_ads";

    // BillingClient.BillingResponseCode
    static final int SERVICE_TIMEOUT = -3, FEATURE_NOT_SUPPORTED = -2, SERVICE_DISCONNECTED = -1, OK = 0, USER_CANCELED = 1,
            SERVICE_UNAVAILABLE = 2, BILLING_UNAVAILABLE = 3, ITEM_UNAVAILABLE = 4, DEVELOPER_ERROR = 5, ERROR = 6,
            ITEM_ALREADY_OWNED = 7, ITEM_NOT_OWNED = 8, NETWORK_ERROR = 12;

    private BillingJson() {}

    /** The page's error code for a Play response code. */
    static String errorFor(int responseCode) {
        switch (responseCode) {
            case USER_CANCELED: return "USER_CANCELED";
            case ITEM_ALREADY_OWNED: return "ITEM_ALREADY_OWNED";
            case SERVICE_UNAVAILABLE: case NETWORK_ERROR: return "NETWORK";
            case BILLING_UNAVAILABLE: case FEATURE_NOT_SUPPORTED: case SERVICE_DISCONNECTED: case SERVICE_TIMEOUT:
            case ITEM_UNAVAILABLE: return "UNAVAILABLE";
            default: return "ERROR";
        }
    }

    /** "tablet" when the smallest screen width is 600 dp or more, otherwise "phone". */
    static String deviceClass(int smallestScreenWidthDp) {
        return smallestScreenWidthDp >= 600 ? "tablet" : "phone";
    }

    static String error(String code) { return "{\"ok\":false,\"error\":" + quote(code) + "}"; }

    static String query(String price, String deviceClass) {
        return "{\"ok\":true,\"product_id\":" + quote(PRODUCT_ID) + ",\"price\":" + (price == null ? "null" : quote(price))
                + ",\"device_class\":" + quote(deviceClass) + "}";
    }

    static String bought(String token) {
        return "{\"ok\":true,\"product_id\":" + quote(PRODUCT_ID) + ",\"purchase_token\":" + quote(token) + "}";
    }

    /** Restore: only the tokens of purchases that are paid for (not pending), for the one product. */
    static String restored(java.util.List<String> tokens) {
        StringBuilder out = new StringBuilder("{\"ok\":true,\"purchases\":[");
        for (int i = 0; i < tokens.size(); i++) {
            if (i > 0) out.append(',');
            out.append("{\"product_id\":").append(quote(PRODUCT_ID)).append(",\"purchase_token\":").append(quote(tokens.get(i))).append('}');
        }
        return out.append("]}").toString();
    }

    /** A JSON string literal (no org.json here, so it also runs on a desktop JVM). */
    static String quote(String s) {
        StringBuilder out = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': out.append("\\\""); break;
                case '\\': out.append("\\\\"); break;
                case '\n': out.append("\\n"); break;
                case '\r': out.append("\\r"); break;
                case '\t': out.append("\\t"); break;
                default:
                    if (c < 0x20 || c == 0x2028 || c == 0x2029) out.append(String.format("\\u%04x", (int) c));
                    else out.append(c);
            }
        }
        return out.append('"').toString();
    }
}
