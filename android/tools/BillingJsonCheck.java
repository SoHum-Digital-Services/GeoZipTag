import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.Collections;

/**
 * Desktop check of BillingJson (the answers the Play Billing bridge gives the web page). Run from android/:
 *   javac -d /tmp/bjc app/src/main/java/com/geostampcam/mobile/BillingJson.java tools/BillingJsonCheck.java && java -cp /tmp/bjc BillingJsonCheck
 * The expected texts are written out by hand from docs/geoziptag-app/BILLING_BRIDGE.md.
 */
public class BillingJsonCheck {
    static int failures = 0;
    static Class<?> cls;

    static void check(String what, Object got, Object want) {
        boolean ok = want.equals(got);
        System.out.println((ok ? "PASS " : "FAIL ") + what + (ok ? "" : " | got " + got + " want " + want));
        if (!ok) failures++;
    }

    static Object call(String name, Class<?>[] types, Object... args) throws Exception {
        Method m = cls.getDeclaredMethod(name, types);
        m.setAccessible(true);
        return m.invoke(null, args);
    }

    static String s(String name, Object arg) throws Exception {
        return (String) call(name, new Class<?>[] { String.class }, arg);
    }

    static Object productId() throws Exception {
        java.lang.reflect.Field f = cls.getDeclaredField("PRODUCT_ID");
        f.setAccessible(true);
        return f.get(null);
    }

    public static void main(String[] args) throws Exception {
        cls = Class.forName("com.geostampcam.mobile.BillingJson");
        Class<?>[] one = { int.class };
        // Play's response codes -> the page's error codes
        int[] codes = { 1, 7, 2, 12, 3, -2, -1, -3, 4, 5, 6, 8, 99 };
        String[] want = { "USER_CANCELED", "ITEM_ALREADY_OWNED", "NETWORK", "NETWORK", "UNAVAILABLE", "UNAVAILABLE", "UNAVAILABLE",
                "UNAVAILABLE", "UNAVAILABLE", "ERROR", "ERROR", "ERROR", "ERROR" };
        for (int i = 0; i < codes.length; i++) check("response code " + codes[i], call("errorFor", one, codes[i]), want[i]);
        // device class: smallest width 600 dp is the first tablet
        check("599 dp is a phone", call("deviceClass", one, 599), "phone");
        check("600 dp is a tablet", call("deviceClass", one, 600), "tablet");
        check("320 dp is a phone", call("deviceClass", one, 320), "phone");
        check("720 dp is a tablet", call("deviceClass", one, 720), "tablet");
        // the answers
        check("error", s("error", "PENDING"), "{\"ok\":false,\"error\":\"PENDING\"}");
        Class<?>[] two = { String.class, String.class };
        check("query with a price", call("query", two, "₹99.00", "phone"),
                "{\"ok\":true,\"product_id\":\"remove_ads\",\"price\":\"₹99.00\",\"device_class\":\"phone\"}");
        check("query without a price", call("query", two, null, "tablet"),
                "{\"ok\":true,\"product_id\":\"remove_ads\",\"price\":null,\"device_class\":\"tablet\"}");
        check("bought", s("bought", "tok-1"), "{\"ok\":true,\"product_id\":\"remove_ads\",\"purchase_token\":\"tok-1\"}");
        Class<?>[] list = { java.util.List.class };
        check("restore: none", call("restored", list, Collections.emptyList()), "{\"ok\":true,\"purchases\":[]}");
        check("restore: two", call("restored", list, Arrays.asList("a", "b")),
                "{\"ok\":true,\"purchases\":[{\"product_id\":\"remove_ads\",\"purchase_token\":\"a\"},{\"product_id\":\"remove_ads\",\"purchase_token\":\"b\"}]}");
        // quoting: quotes, backslashes, controls and line separators still make valid JSON text
        check("quote escapes", s("quote", "a\"b\\c\n "), "\"a\\\"b\\\\c\\n\\u2028\"");
        check("product id", productId(), "remove_ads");
        System.out.println(failures == 0 ? "all passed" : failures + " failed");
        System.exit(failures == 0 ? 0 : 1);
    }
}
