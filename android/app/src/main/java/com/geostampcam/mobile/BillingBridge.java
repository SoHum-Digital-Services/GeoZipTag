package com.geostampcam.mobile;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import java.util.ArrayList;
import java.util.List;

/**
 * The Google Play Billing side of the page's "Remove ads" purchase (docs/geoziptag-app/BILLING_BRIDGE.md). The page asks
 * (query, buy, restore) and is answered once per callId through window.onBillingResult. Everything here runs on the main thread.
 *
 * Never acknowledges or consumes a purchase: SoHum's server does that after it has checked the purchase with Google.
 * Never logs, stores or shows the purchase token; it goes only into the answer for the page.
 */
final class BillingBridge implements PurchasesUpdatedListener {
    /** Where an answer goes: MainActivity runs window.onBillingResult(callId, json) in the page. */
    interface Page { void answer(String callId, String json); }

    private static final long BUY_SECONDS = 110;   // the page gives up on a buy after 120 s

    private final Activity activity;
    private final Page page;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final BillingClient client;
    private ProductDetails product;
    private String buyCallId;       // the one purchase sheet that may be open
    private Runnable buyTimeout;
    private boolean connecting;
    private final List<Runnable> waiting = new ArrayList<>();
    private final List<Runnable> waitingFail = new ArrayList<>();

    BillingBridge(Activity activity, Page page) {
        this.activity = activity;
        this.page = page;
        client = BillingClient.newBuilder(activity.getApplicationContext())
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
    }

    // ---- the three calls from the page ----

    void query(String callId) {
        withProduct(callId, () -> {
            ProductDetails.OneTimePurchaseOfferDetails offer = product.getOneTimePurchaseOfferDetails();
            String price = offer == null ? null : offer.getFormattedPrice();
            page.answer(callId, BillingJson.query(price, BillingJson.deviceClass(
                    activity.getResources().getConfiguration().smallestScreenWidthDp)));
        });
    }

    void buy(String callId) {
        if (buyCallId != null) { page.answer(callId, BillingJson.error("ERROR")); return; }   // one purchase sheet at a time
        buyCallId = callId;
        withProduct(callId, () -> {
            BillingFlowParams params = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(java.util.Collections.singletonList(
                            BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product).build()))
                    .build();
            BillingResult result = client.launchBillingFlow(activity, params);
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                finishBuy(BillingJson.error(BillingJson.errorFor(result.getResponseCode())));
            } else {
                buyTimeout = () -> finishBuy(BillingJson.error("ERROR"));
                main.postDelayed(buyTimeout, BUY_SECONDS * 1000);
            }
        });
    }

    void restore(String callId) {
        connected(() -> client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (result, purchases) -> {
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        page.answer(callId, BillingJson.error(BillingJson.errorFor(result.getResponseCode())));
                        return;
                    }
                    List<String> tokens = new ArrayList<>();
                    for (Purchase purchase : purchases) {
                        if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED
                                && purchase.getProducts().contains(BillingJson.PRODUCT_ID)) tokens.add(purchase.getPurchaseToken());
                    }
                    page.answer(callId, BillingJson.restored(tokens));
                }), () -> page.answer(callId, BillingJson.error("UNAVAILABLE")));
    }

    void end() {
        if (buyTimeout != null) main.removeCallbacks(buyTimeout);
        if (client.isReady()) client.endConnection();
    }

    // ---- Play's answer after the purchase sheet ----

    @Override public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        if (buyCallId == null) return;   // not a sheet this page opened (the next Restore will find such a purchase)
        int code = result.getResponseCode();
        if (code != BillingClient.BillingResponseCode.OK) { finishBuy(BillingJson.error(BillingJson.errorFor(code))); return; }
        if (purchases != null) {
            boolean pending = false;
            for (Purchase purchase : purchases) {
                if (!purchase.getProducts().contains(BillingJson.PRODUCT_ID)) continue;
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) { finishBuy(BillingJson.bought(purchase.getPurchaseToken())); return; }
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) pending = true;
            }
            if (pending) { finishBuy(BillingJson.error("PENDING")); return; }
        }
        finishBuy(BillingJson.error("ERROR"));
    }

    private void finishBuy(String json) {
        String id = buyCallId;
        buyCallId = null;
        if (buyTimeout != null) { main.removeCallbacks(buyTimeout); buyTimeout = null; }
        if (id != null) page.answer(id, json);
    }

    // ---- plumbing ----

    /** Runs onReady once connected to Play, or onFail if Play cannot be reached. */
    private void connected(Runnable onReady, Runnable onFail) {
        if (client.isReady()) { onReady.run(); return; }
        waiting.add(onReady);
        waitingFail.add(onFail);
        if (connecting) return;
        connecting = true;
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult result) {
                connecting = false;
                boolean ok = result.getResponseCode() == BillingClient.BillingResponseCode.OK;
                List<Runnable> run = new ArrayList<>(ok ? waiting : waitingFail);
                waiting.clear();
                waitingFail.clear();
                for (Runnable r : run) r.run();
            }
            @Override public void onBillingServiceDisconnected() { connecting = false; }   // auto-reconnect is on; the next call connects again
        });
    }

    /** Connects and loads the product's details (price, and what the purchase sheet needs), then runs onReady. */
    private void withProduct(String callId, Runnable onReady) {
        Runnable fail = () -> {
            if (callId.equals(buyCallId)) finishBuy(BillingJson.error("UNAVAILABLE"));
            else page.answer(callId, BillingJson.error("UNAVAILABLE"));
        };
        connected(() -> {
            if (product != null) { onReady.run(); return; }
            client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(
                    java.util.Collections.singletonList(QueryProductDetailsParams.Product.newBuilder()
                            .setProductId(BillingJson.PRODUCT_ID).setProductType(BillingClient.ProductType.INAPP).build())).build(),
                    (result, details) -> {
                        List<ProductDetails> found = details == null ? null : details.getProductDetailsList();
                        if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || found == null || found.isEmpty()) {
                            // no such product in Play (not created yet, or not active): the page hides its buy row
                            String error = BillingJson.errorFor(result.getResponseCode());
                            String json = BillingJson.error("ERROR".equals(error) ? "UNAVAILABLE" : error);
                            if (callId.equals(buyCallId)) finishBuy(json);
                            else page.answer(callId, json);
                            return;
                        }
                        product = found.get(0);
                        onReady.run();
                    });
        }, fail);
    }
}
