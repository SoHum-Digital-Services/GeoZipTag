# Billing bridge: what the web app needs from the Android stage

Status: **implemented for Android 1.32 (code 33) in `BillingBridge.java` / `BillingJson.java`; not yet tested with a real Play purchase.** The web app (this PR) feature-detects these functions on `window.AndroidHost`.
No shipped build (including live 1.31) has them, so no shipped build shows a buy, restore or move button. The browser app
and the iPhone app never have them. All three functions must exist, or none of the buttons appears.

## Product

- Play product id: `remove_ads` (one-time, non-consumable, in-app product). It must match `GEOZIPTAG_PLAY_PRODUCT_IDS` on the server.
- Price: set in Play Console; the app shows whatever text Play returns (`ProductDetails.getOneTimePurchaseOfferDetails().getFormattedPrice()`). Nothing in the web app hard-codes a price.
- Play Billing Library **8 or later** (library 7's deadline passed on 2026-08-31).

## Calling convention

Each call takes a `callId` string chosen by the web app and returns immediately. The app answers later, on the main/web
thread, by running `window.onBillingResult(callId, jsonText)` exactly once (`jsonText` is a JSON string). The web app gives
up on a call after 15 s for `billingQuery` and 120 s for `billingBuy` / `billingRestore`.

| Function | Result JSON |
|---|---|
| `billingQuery(callId)` | `{"ok":true,"product_id":"remove_ads","price":"₹99.00","device_class":"phone"}` or `{"ok":false,"error":"UNAVAILABLE"}`. `price` may be `null` if Play has no price yet. |
| `billingBuy(callId)` | Opens the Play purchase sheet. Purchased: `{"ok":true,"product_id":"remove_ads","purchase_token":"..."}`. Otherwise `{"ok":false,"error":CODE}`. |
| `billingRestore(callId)` | `queryPurchasesAsync(INAPP)`: `{"ok":true,"purchases":[{"product_id":"remove_ads","purchase_token":"..."}]}`; an empty list means nothing to restore. Only purchases in state PURCHASED (not PENDING). |

Error codes (`error`): `USER_CANCELED`, `PENDING`, `ITEM_ALREADY_OWNED`, `UNAVAILABLE` (no Play, billing unsupported, service disconnected), `NETWORK`, `ERROR`. Any other value is treated as `ERROR`.

## device_class

Computed natively, once: `resources.configuration.smallestScreenWidthDp >= 600` → `"tablet"`, otherwise `"phone"`. The web app
sends it unchanged as `device_class`; it accepts only those two values.

## Rules for the native side

- **Acknowledge in the app is not needed:** the server acknowledges the purchase (`purchases.products.acknowledge`) after it verifies it. Do not acknowledge in the app, or the three-day window could pass unverified.
- Never log, persist or show `purchase_token`; it travels only in the `onBillingResult` string and is dropped by the web app after the request (the Move step keeps it in page memory for one tap).
- Do not consume the purchase (it is non-consumable).
- If a purchase completes while the web app is not running, the next `billingRestore` returns it; the web app does not need a separate callback.
- `billingQuery` is called when Settings loads; it must not start any UI.

## Web app behaviour (for reference)

- Remove ads: `billingBuy` → `verify_store_purchase` (no `move`).
- Restore purchase: `billingRestore` → `verify_store_purchase` (no `move`, ever).
- Move: appears only after the server answered `SLOT_TAKEN`; one tap sends the same token once with `move: true`.
- Errors handled: `PURCHASE_NOT_VALID`, `PURCHASE_PENDING`, `SLOT_TAKEN`, `STORE_UNAVAILABLE`, `NOT_CONFIGURED` ("not available yet"), 429, network failure.
