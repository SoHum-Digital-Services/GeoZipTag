package com.geostampcam.mobile;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.ExifInterface;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import android.widget.FrameLayout;
import android.widget.Toast;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.MobileAds;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.PublicKey;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    // Signed web updates are published here by the GitHub Pages workflow (see tools/ota/README.md).
    private static final String SITE_URL = "https://sohum-digital-services.github.io/GeoZipTag/";
    private static final String OTA_URL = SITE_URL + "ota/";
    // Every change on a work branch is published here instead (Settings > Preview versions); only main goes live.
    private static final String OTA_PREVIEW_URL = SITE_URL + "preview/ota/";
    private static final long OTA_CHECK_INTERVAL = 30 * 60 * 1000L;
    private static final int CAMERA_ACCESS = 1, LOCATION_ACCESS = 2, PICKER_CAMERA_ACCESS = 3;
    private static final int CHOOSE_IMAGE = 4, SAVE_DOCUMENT = 5, PHONE_LOCATION_ACCESS = 6, STORAGE_ACCESS = 7,
            NATIVE_CAMERA_ACCESS = 8;
    private static final int PHONE_WITHOUT_LOCATION = 1, PHONE_WITH_LOCATION = 2;
    private static final long MAX_FIX_AGE = 60_000;
    private static final int MAX_PAYLOAD = 28 * 1024 * 1024;
    private static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self'; "
            + "img-src 'self' blob: data: https://ziebgspujtdzkiwyybsa.supabase.co; media-src 'self' blob:; font-src 'self'; manifest-src 'self'; "
            + "connect-src 'self' blob: https://photon.komoot.io https://nominatim.openstreetmap.org https://*.arcgis.com https://ziebgspujtdzkiwyybsa.supabase.co; "
            + "frame-src 'none'; base-uri 'none'; form-action 'self'";
    // The same headers go with every app file, so they are built once.
    private static final Map<String, String> WEB_HEADERS;
    static {
        Map<String, String> headers = new HashMap<>();
        headers.put("Content-Security-Policy", CSP);
        headers.put("X-Content-Type-Options", "nosniff");
        WEB_HEADERS = java.util.Collections.unmodifiableMap(headers);
    }
    // Checks for names and ids that come from the page (compiled once instead of on every call).
    private static final java.util.regex.Pattern ID = java.util.regex.Pattern.compile("[A-Za-z0-9_-]{1,40}");
    private static final java.util.regex.Pattern MEDIA_NAME = java.util.regex.Pattern.compile("GeoZipTag-[A-Za-z0-9_-]{1,95}\\.(jpg|mp4|webm)");
    private static final java.util.regex.Pattern PHOTO_NAME = java.util.regex.Pattern.compile("GeoZipTag-[A-Za-z0-9_-]{1,95}\\.jpg");
    private static final java.util.regex.Pattern VIDEO_NAME = java.util.regex.Pattern.compile("GeoZipTag-[A-Za-z0-9_-]{1,95}\\.(mp4|webm)");
    private static final java.util.regex.Pattern CSV_NAME = java.util.regex.Pattern.compile("GeoZipTag-[A-Za-z0-9_-]{1,95}\\.csv");
    private static boolean valid(java.util.regex.Pattern pattern, String value) {
        return value != null && pattern.matcher(value).matches();
    }
    private final ExecutorService storage = Executors.newSingleThreadExecutor();
    private final ExecutorService lookups = Executors.newSingleThreadExecutor();
    private WebView cameraView;
    private FrameLayout root;
    private LaunchSplash splash;
    // The banner ad: a native view over the page, only where the page puts its ad slot (the photo view).
    private FrameLayout adSlot;
    private AdView banner;
    private boolean adsStarted;
    private WebView reportView;
    private PermissionRequest cameraPermission;
    private GeolocationPermissions.Callback locationPermission;
    private String locationOrigin;
    private ValueCallback<Uri[]> pickerCallback;
    private Uri capturedImage;
    private File capturedFile;
    private volatile int nextPhoneMode;
    private int phoneMode;
    private LocationManager phoneLocationManager;
    private Location phoneFix;
    private boolean waitingForPhoneFix;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable openAfterLocation = this::openPhoneAfterLocation;
    private final LocationListener phoneListener = new LocationListener() {
        @Override public void onLocationChanged(Location location) {
            updatePhoneFix(location);
            if (isFresh(phoneFix, System.currentTimeMillis())) openPhoneAfterLocation();
        }
        @Override public void onProviderEnabled(String provider) {}
        @Override public void onProviderDisabled(String provider) {}
        @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
    };
    private byte[] pendingDocument;
    private final ArrayList<Object[]> pendingLegacySaves = new ArrayList<>();
    // Where this session's photos went in the gallery (API 29+), so the photo view can delete them again.
    private final Map<String, Uri> savedPhotos = new ConcurrentHashMap<>();
    private boolean storageRequested, savedOnce;
    private Toast saveToast;
    private AlertDialog exitDialog;
    private final ExecutorService updates = Executors.newSingleThreadExecutor();
    private volatile OtaUpdater ota;           // the one in use: live or preview (each keeps its own downloads)
    private OtaUpdater otaLive, otaPreview;
    private String updateChannel = "live";
    private volatile File otaRoot;   // update served to the current page (null = the files bundled in the APK)
    private long lastOtaCheck;
    private String appVersionName = "";
    // The phone's own camera (preview behind the page), its last photos for the page, and volume-key capture.
    private NativeCamera nativeCamera;
    private final java.util.LinkedHashMap<String, byte[]> nativePhotos = new java.util.LinkedHashMap<>();
    private final java.util.LinkedHashMap<String, byte[]> stampedPhotos = new java.util.LinkedHashMap<>();   // photos stamped here, for the page to pick up
    private final ExecutorService stamping = Executors.newSingleThreadExecutor();
    private final Map<String, Object[]> videoParts = new ConcurrentHashMap<>();   // id -> name, file, stream
    private String pendingCameraFacing;
    private volatile boolean volumeShutter;
    private volatile String[] shareText;   // file name and the words for its next share; see setShareText
    private String bundledWebLabel = "bundled";

    @Override public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff000000);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.displayCutout());
                android.graphics.Insets keyboard = insets.getInsets(android.view.WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                return insets;
            });
        }
        nativeCamera = new NativeCamera(this, new NativeCamera.Listener() {
            @Override public void onState(JSONObject state) {
                callPage("window.onNativeCamera && window.onNativeCamera(" + state + ")");
            }
            @Override public void onFirstFrame() {
                callPage("window.onNativeCameraFrame && window.onNativeCameraFrame()");
            }
            @Override public void onPhoto(String id, byte[] jpeg) {
                int[] info = null;
                if (jpeg != null) {
                    synchronized (nativePhotos) {
                        nativePhotos.put(id, jpeg);
                        while (nativePhotos.size() > 3) nativePhotos.remove(nativePhotos.keySet().iterator().next());
                    }
                    info = photoInfo(jpeg);
                }
                // The size is the upright picture's, so the page can plan the stamp without loading the 12 MP photo.
                callPage("window.onNativePhoto && window.onNativePhoto(" + JSONObject.quote(id) + "," + (jpeg != null)
                        + (info != null ? "," + info[1] + "," + info[2] : "") + ")");
            }
        });
        root.addView(nativeCamera.view, new FrameLayout.LayoutParams(-1, -1));
        cameraView = new WebView(this);
        root.addView(cameraView, new FrameLayout.LayoutParams(-1, -1));
        splash = new LaunchSplash(this);
        root.addView(splash, new FrameLayout.LayoutParams(-1, -1));
        // Failsafe: if the page itself never loads (so it can never report ready or a problem), do not hide it forever.
        root.postDelayed(() -> dismissSplash(true), 30000);
        setContentView(root);
        // The launch picture in the window background was only for the first moment (the splash view now shows it).
        // A plain colour frees the decoded picture and saves drawing it under every frame.
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(0xff000000));
        // Start the ads SDK in the background a moment after launch (after the camera has started),
        // so the first banner in the photo view appears quickly. Nothing waits for it.
        root.postDelayed(this::startAds, 2000);
        configureCameraView();
        initOta();
        cameraView.loadUrl(HOME);
        // The first check waits until the page is up, so it compares against the files actually running.
        lastOtaCheck = System.currentTimeMillis();
        mainHandler.postDelayed(() -> {
            lastOtaCheck = 0;
            runOtaCheck(false);
        }, 3000);
        if (Build.VERSION.SDK_INT >= 33) {
            // Android 16 apps no longer receive onBackPressed(); the back gesture goes through this callback.
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        storage.execute(this::removeExpiredCache);
    }

    /** Lifts the launch video; the view (and its video player and picture) is let go once it has faded out. */
    private void dismissSplash(boolean immediately) {
        LaunchSplash current = splash;
        if (current != null) current.dismiss(immediately, () -> {
            if (splash == current) splash = null;
            // The navy bars belong to the launch screen; the camera screen has black ones.
            getWindow().setStatusBarColor(0xff000000);
            getWindow().setNavigationBarColor(0xff000000);
        });
    }

    private void configureCameraView() {
        WebSettings settings = cameraView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        cameraView.setBackgroundColor(0x00000000);   // see-through where the page shows the camera preview
        cameraView.addJavascriptInterface(new AndroidHost(), "AndroidHost");
        cameraView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!isLocal(url)) return null;
                return asset(url);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (isLocal(request.getUrl())) return false;
                if (request.isForMainFrame() && request.hasGesture()
                        && "https".equals(request.getUrl().getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); }
                    catch (ActivityNotFoundException ignored) { notifyUser("No browser is available."); }
                }
                return true;
            }
        });
        cameraView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean video = false, audio = false;
                    for (String resource : request.getResources()) {
                        video |= PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource);
                        audio |= PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource);
                    }
                    if (!video || !isLocal(request.getOrigin()) || cameraPermission != null) {
                        request.deny();
                        return;
                    }
                    // Video mode also records sound; ask Android for whatever is still missing.
                    ArrayList<String> missing = new ArrayList<>();
                    if (!hasCameraPermission()) missing.add(Manifest.permission.CAMERA);
                    if (audio && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                        missing.add(Manifest.permission.RECORD_AUDIO);
                    }
                    if (missing.isEmpty()) {
                        grantMedia(request);
                    } else {
                        cameraPermission = request;
                        requestPermissions(missing.toArray(new String[0]), CAMERA_ACCESS);
                    }
                });
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (cameraPermission == request) cameraPermission = null;
            }

            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!isLocal(Uri.parse(origin)) || locationPermission != null) {
                    callback.invoke(origin, false, false);
                } else if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                } else {
                    locationOrigin = origin;
                    locationPermission = callback;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION_ACCESS);
                }
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (pickerCallback != null) {
                    callback.onReceiveValue(null);
                    return true;
                }
                pickerCallback = callback;
                phoneMode = nextPhoneMode;
                nextPhoneMode = 0;
                if (params.isCaptureEnabled() || phoneMode != 0) {
                    if (hasCameraPermission()) preparePhoneLocation();
                    else requestPermissions(new String[]{Manifest.permission.CAMERA}, PICKER_CAMERA_ACCESS);
                } else {
                    openImagePicker();
                }
                return true;
            }
        });
    }

    private static boolean isLocal(Uri url) {
        return url != null && "https".equals(url.getScheme()) && HOST.equals(url.getHost())
                && (url.getPort() == -1 || url.getPort() == 443);
    }

    private WebResourceResponse asset(Uri url) {
        String path = url.getPath();
        if (path == null || path.equals("/")) path = "/index.html";
        if (path.startsWith("/stamped-photo/") && path.endsWith(".jpg")) {
            byte[] photo;
            synchronized (stampedPhotos) { photo = stampedPhotos.get(path.substring(15, path.length() - 4)); }
            if (photo != null) return new WebResourceResponse("image/jpeg", null, new ByteArrayInputStream(photo));
        }
        if (path.startsWith("/native-photo/") && path.endsWith(".jpg")) {
            byte[] photo;
            synchronized (nativePhotos) { photo = nativePhotos.get(path.substring(14, path.length() - 4)); }
            if (photo != null) return new WebResourceResponse("image/jpeg", null, new ByteArrayInputStream(photo));
        }
        // Only these app files are served; anything else gets a local 404.
        if (OtaUpdater.isWebPath(path)) {
            String mime = assetType(path);
            try {
                return new WebResourceResponse(mime, "UTF-8", 200, "OK", WEB_HEADERS, openWebFile(path));
            } catch (IOException ignored) {
                // Return a local 404 so the WebView never loads remote app code.
            }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
                new ByteArrayInputStream("Not found".getBytes(StandardCharsets.UTF_8)));
    }

    private static String assetType(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".txt")) return "text/plain";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".jpg")) return "image/jpeg";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        return "text/javascript";
    }

    private InputStream openWebFile(String path) throws IOException {
        OtaUpdater updater = ota;
        if (updater != null) {
            // A new page load picks the bundle (a staged update is promoted here); its files then stay consistent.
            if (path.equals("/index.html")) otaRoot = updater.servingRoot();
            File root = otaRoot;
            if (root != null) {
                File file = new File(root, path.substring(1));
                if (file.isFile()) return new FileInputStream(file);
            }
        }
        return getAssets().open("web" + path);
    }

    private String readAssetText(String name) throws IOException {
        return new String(OtaUpdater.readAll(getAssets().open(name), 64 * 1024), StandardCharsets.UTF_8);
    }

    private void initOta() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            appVersionName = info.versionName == null ? "" : info.versionName;
            long code = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
            String[] bundled = readAssetText("ota-version.txt").split("\\s+");
            long bundledVersion = Long.parseLong(bundled[0]);
            bundledWebLabel = bundled.length > 1 ? bundled[1] : "bundled";
            PublicKey key = OtaUpdater.parseKey(readAssetText("ota-public-key.b64"));
            OtaUpdater.Assets bundledFiles = path -> getAssets().open("web/" + path);
            otaLive = new OtaUpdater(new File(getFilesDir(), "ota"), bundledFiles,
                    new OtaUpdater.HttpsFetcher(OTA_URL), key, code, bundledVersion, bundledWebLabel);
            otaPreview = new OtaUpdater(new File(getFilesDir(), "ota-preview"), bundledFiles,
                    new OtaUpdater.HttpsFetcher(OTA_PREVIEW_URL), key, code, bundledVersion, bundledWebLabel);
            updateChannel = "preview".equals(getSharedPreferences("update", MODE_PRIVATE).getString("channel", "live"))
                    ? "preview" : "live";
            ota = "preview".equals(updateChannel) ? otaPreview : otaLive;
        } catch (Exception error) {
            ota = null;   // no updates in this build; the bundled web files keep working
        }
    }

    // Looks for a signed web update in the background; a downloaded one applies on the next page load.
    private void runOtaCheck(boolean manual) {
        OtaUpdater updater = ota;
        if (updater == null || isFinishing() || isDestroyed()) {
            if (manual) sendOtaStatus("error", "Updates are not available in this build.");
            return;
        }
        long now = System.currentTimeMillis();
        if (!manual && now - lastOtaCheck < OTA_CHECK_INTERVAL) return;
        lastOtaCheck = now;
        if (manual) sendOtaStatus("checking", "");
        updates.execute(() -> {
            OtaUpdater.Result result = updater.check();
            // Background checks stage an update silently: it is applied on the next cold start (openWebFile
            // promotes it on the first page load), so no "Update ready" pill appears over the camera.
            if (manual) sendOtaStatus(result.state, result.detail);
        });
    }

    private void sendOtaStatus(String state, String detail) {
        callPage("window.onOtaStatus && window.onOtaStatus(" + JSONObject.quote(state) + "," + JSONObject.quote(detail) + ")");
    }

    /** Grants the page the camera, and the microphone when it asked for it and Android allows it. */
    private void grantMedia(PermissionRequest request) {
        ArrayList<String> granted = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
                    || (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)
                        && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)) {
                granted.add(resource);
            }
        }
        request.grant(granted.toArray(new String[0]));
    }

    private boolean hasCameraPermission() {
        return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == CAMERA_ACCESS && cameraPermission != null) {
            PermissionRequest pending = cameraPermission;
            cameraPermission = null;
            if (hasCameraPermission()) grantMedia(pending);
            else pending.deny();
        } else if (code == LOCATION_ACCESS && locationPermission != null) {
            locationPermission.invoke(locationOrigin, hasLocationPermission(), false);
            locationPermission = null;
            locationOrigin = null;
        } else if (code == PICKER_CAMERA_ACCESS && pickerCallback != null) {
            if (hasCameraPermission()) preparePhoneLocation();
            else openImagePicker();
        } else if (code == PHONE_LOCATION_ACCESS && pickerCallback != null) {
            beginPhoneLocation();
        } else if (code == NATIVE_CAMERA_ACCESS) {
            String facing = pendingCameraFacing;
            pendingCameraFacing = null;
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) nativeCamera.start(facing);
            else callPage("window.onNativeCamera && window.onNativeCamera({\"ok\":false,\"error\":\"denied\"})");
        } else if (code == STORAGE_ACCESS) {
            storageRequested = false;
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            ArrayList<Object[]> queue;
            synchronized (pendingLegacySaves) {
                queue = new ArrayList<>(pendingLegacySaves);
                pendingLegacySaves.clear();
            }
            if (granted) {
                storage.execute(() -> {
                    for (Object[] item : queue) {
                        try { saveLegacy((String) item[0], (byte[]) item[1]); }
                        catch (IOException | SecurityException error) { notifyUser("Could not save the photo."); }
                    }
                });
            } else if (!queue.isEmpty()) {
                Object[] last = queue.get(queue.size() - 1);
                notifyUser("Allow storage access to save photos automatically.");
                createPhotoDocument((String) last[0], (byte[]) last[1]);
            }
        }
    }

    private void preparePhoneLocation() {
        if (phoneMode != PHONE_WITH_LOCATION) {
            openDeviceCamera();
        } else if (!hasLocationPermission()) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION}, PHONE_LOCATION_ACCESS);
        } else {
            beginPhoneLocation();
        }
    }

    private void beginPhoneLocation() {
        if (!hasLocationPermission()) {
            openDeviceCamera();
            return;
        }
        phoneLocationManager = (LocationManager) getSystemService(LOCATION_SERVICE);
        if (phoneLocationManager == null) {
            openDeviceCamera();
            return;
        }
        boolean listening = false;
        for (String provider : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
            try {
                if (!phoneLocationManager.isProviderEnabled(provider)) continue;
                updatePhoneFix(phoneLocationManager.getLastKnownLocation(provider));
                phoneLocationManager.requestLocationUpdates(provider, 1000, 0, phoneListener,
                        Looper.getMainLooper());
                listening = true;
            } catch (SecurityException | IllegalArgumentException ignored) {
                // A coarse-only permission can leave GPS unavailable.
            }
        }
        if (listening && !isFresh(phoneFix, System.currentTimeMillis())) {
            waitingForPhoneFix = true;
            mainHandler.postDelayed(openAfterLocation, 2200);
        } else {
            openDeviceCamera();
        }
    }

    private void updatePhoneFix(Location candidate) {
        if (candidate == null) return;
        if (phoneFix == null || candidate.getTime() > phoneFix.getTime()
                || (candidate.getTime() == phoneFix.getTime() && candidate.getAccuracy() < phoneFix.getAccuracy())) {
            phoneFix = candidate;
        }
    }

    private static boolean isFresh(Location location, long time) {
        return location != null && Math.abs(time - location.getTime()) <= MAX_FIX_AGE;
    }

    private void openPhoneAfterLocation() {
        if (!waitingForPhoneFix) return;
        waitingForPhoneFix = false;
        mainHandler.removeCallbacks(openAfterLocation);
        if (pickerCallback != null && !isFinishing()) openDeviceCamera();
    }

    private void stopPhoneLocation() {
        waitingForPhoneFix = false;
        mainHandler.removeCallbacks(openAfterLocation);
        if (phoneLocationManager != null) {
            try { phoneLocationManager.removeUpdates(phoneListener); }
            catch (SecurityException ignored) {}
        }
        phoneLocationManager = null;
    }

    private void openDeviceCamera() {
        String filename = "capture-" + UUID.randomUUID() + ".jpg";
        File file = new File(CacheImageProvider.folder(this, "captured"), filename);
        try {
            if (!file.createNewFile()) throw new IOException("Capture already exists");
            capturedFile = file;
            capturedImage = CacheImageProvider.uriFor("captured", filename);
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, capturedImage);
            intent.setClipData(ClipData.newRawUri("Photo", capturedImage));
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(intent, CHOOSE_IMAGE);
        } catch (IOException | ActivityNotFoundException | SecurityException error) {
            capturedImage = null;
            capturedFile = null;
            file.delete();
            openImagePicker();
        }
    }

    private void openImagePicker() {
        stopPhoneLocation();
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*");
        try { startActivityForResult(intent, CHOOSE_IMAGE); }
        catch (ActivityNotFoundException error) {
            completePhonePicker(null);
            notifyUser("No image picker is available.");
        }
    }

    private void finishImagePicker(Uri image) {
        stopPhoneLocation();
        phoneMode = 0;
        phoneFix = null;
        if (pickerCallback != null) pickerCallback.onReceiveValue(image == null ? null : new Uri[]{image});
        pickerCallback = null;
        capturedImage = null;
        if (image == null && capturedFile != null) capturedFile.delete();
        capturedFile = null;
    }

    @Override protected void onActivityResult(int request, int outcome, Intent data) {
        super.onActivityResult(request, outcome, data);
        if (request == CHOOSE_IMAGE) {
            Uri selected = null;
            if (outcome == RESULT_OK) {
                if (capturedFile != null) {
                    if (capturedFile.length() == 0 && data != null && data.getExtras() != null
                            && data.getExtras().get("data") instanceof Bitmap) {
                        Bitmap thumbnail = (Bitmap) data.getExtras().get("data");
                        try (OutputStream out = new FileOutputStream(capturedFile)) {
                            thumbnail.compress(Bitmap.CompressFormat.JPEG, 95, out);
                        } catch (IOException ignored) {
                            // Fall back to the picker if the camera returned no usable image.
                        }
                    }
                    if (capturedFile.length() > 0) selected = capturedImage;
                    else {
                        capturedFile.delete();
                        capturedImage = null;
                        capturedFile = null;
                        openImagePicker();
                        return;
                    }
                } else if (data != null && "content".equals(data.getScheme())) {
                    selected = data.getData();
                }
            }
            completePhonePicker(selected);
        } else if (request == SAVE_DOCUMENT) {
            byte[] bytes = pendingDocument;
            pendingDocument = null;
            if (outcome == RESULT_OK && data != null && data.getData() != null && bytes != null) {
                Uri path = data.getData();
                storage.execute(() -> {
                    try {
                        write(path, bytes);
                        notifyUser("Photo saved.");
                    } catch (IOException | SecurityException error) { notifyUser("Could not save the photo."); }
                });
            }
        }
    }

    private void completePhonePicker(Uri selected) {
        stopPhoneLocation();
        if (phoneMode == 0) {
            finishImagePicker(selected);
            return;
        }
        if (selected == null) {
            cameraView.evaluateJavascript("window.setPhoneCameraMetadata(null)", null);
            finishImagePicker(null);
            return;
        }

        File photo = capturedFile;
        Location location = phoneMode == PHONE_WITH_LOCATION && hasLocationPermission() ? phoneFix : null;
        boolean useExifLocation = phoneMode == PHONE_WITH_LOCATION && hasLocationPermission();
        storage.execute(() -> {
            JSONObject metadata = new JSONObject();
            try {
                metadata.put("camera", photo != null);
                if (photo != null) {
                    long takenAt = photo.lastModified();
                    float[] coordinates = null;
                    try {
                        ExifInterface exif = new ExifInterface(photo.getAbsolutePath());
                        takenAt = captureTime(exif, takenAt);
                        if (useExifLocation) {
                            float[] candidate = new float[2];
                            if (exif.getLatLong(candidate)) coordinates = candidate;
                        }
                    } catch (IOException ignored) {
                        // The camera can return a JPEG without EXIF metadata.
                    }
                    metadata.put("takenAt", takenAt);
                    if (coordinates != null) {
                        metadata.put("lat", (double) coordinates[0]);
                        metadata.put("lon", (double) coordinates[1]);
                    } else if (isFresh(location, takenAt)) {
                        metadata.put("lat", location.getLatitude());
                        metadata.put("lon", location.getLongitude());
                    }
                }
            } catch (JSONException ignored) {
                // Continue with the image when optional metadata is invalid.
            }
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed() || pickerCallback == null) return;
                cameraView.evaluateJavascript("window.setPhoneCameraMetadata(" + metadata + ")",
                        ignored -> finishImagePicker(selected));
            });
        });
    }

    private static long captureTime(ExifInterface exif, long fallback) {
        String value = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL);
        if (value == null) value = exif.getAttribute(ExifInterface.TAG_DATETIME);
        if (value == null || value.length() < 19) return fallback;
        SimpleDateFormat parser = new SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US);
        parser.setLenient(false);
        String offset = exif.getAttribute("OffsetTimeOriginal");
        if (offset != null && offset.matches("[+-][0-9]{2}:[0-9]{2}")) {
            parser.setTimeZone(TimeZone.getTimeZone("GMT" + offset));
        }
        try {
            Date date = parser.parse(value.substring(0, 19));
            return date == null || date.getTime() <= 0 ? fallback : date.getTime();
        } catch (ParseException ignored) {
            return fallback;
        }
    }

    public final class AndroidHost {
        @JavascriptInterface public String updateInfo() {
            OtaUpdater updater = ota;
            JSONObject json = new JSONObject();
            try {
                json.put("app", appVersionName);
                json.put("updates", updater != null);
                json.put("web", updater != null ? updater.activeLabel() : bundledWebLabel);
                String pending = updater != null ? updater.pendingLabel() : null;
                json.put("pending", pending != null);
                json.put("pendingLabel", pending == null ? "" : pending);
                json.put("channel", updateChannel);
            } catch (JSONException ignored) {
                // Fall through with whatever was filled in.
            }
            return json.toString();
        }

        @JavascriptInterface public void checkForUpdates() {
            runOnUiThread(() -> runOtaCheck(true));
        }

        // The page loaded and started properly: an update that was being served is good.
        @JavascriptInterface public void otaConfirm() {
            OtaUpdater updater = ota;
            if (updater != null) updater.confirm();
        }

        /** "live" or "preview": which published version this phone follows. Each keeps its own downloads. */
        @JavascriptInterface public void setUpdateChannel(String channel) {
            if (!"live".equals(channel) && !"preview".equals(channel)) return;
            runOnUiThread(() -> {
                if (otaLive == null || isFinishing() || isDestroyed() || channel.equals(updateChannel)) return;
                updateChannel = channel;
                getSharedPreferences("update", MODE_PRIVATE).edit().putString("channel", channel).apply();
                ota = "preview".equals(channel) ? otaPreview : otaLive;
                otaRoot = null;
                cameraView.loadUrl(HOME);   // the page starts again on the other version's files
                mainHandler.postDelayed(() -> runOtaCheck(true), 2500);   // then fetches that version's newest update
            });
        }

        // Loads the page again, which switches to a downloaded update. The native camera is closed first and the
        // page is reloaded only once it has really closed, so the new page starts with a free camera.
        @JavascriptInterface public void applyUpdate() {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                nativeCamera.stopAndThen(() -> {
                    if (!isFinishing() && !isDestroyed()) cameraView.loadUrl(HOME);
                });
            });
        }

        // ---- The phone's own camera (same calls as the iPhone app) ----
        @JavascriptInterface public void cameraStart(String facing) {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    nativeCamera.start(facing);
                } else {
                    pendingCameraFacing = facing;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, NATIVE_CAMERA_ACCESS);
                }
            });
        }

        @JavascriptInterface public void cameraStop() { runOnUiThread(() -> nativeCamera.stop()); }

        /** The page finished its startup checks: the launch video leaves (after its 3 s minimum). */
        @JavascriptInterface public void launchReady() {
            runOnUiThread(() -> dismissSplash(false));
        }

        /** Startup is stuck: the video leaves at once so the page's recovery panel (Retry / Open Settings) can be seen. */
        @JavascriptInterface public void launchProblem() {
            runOnUiThread(() -> dismissSplash(true));
        }

        /** A light tick when a swipe or wheel clicks into place (no permission needed). */
        @JavascriptInterface public void haptic() {
            runOnUiThread(() -> {
                if (!isFinishing() && !isDestroyed()) cameraView.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK);
            });
        }

        /**
         * Display flash for the front camera: the page turns the screen white and asks for full brightness
         * (1) for the photo, then back to the phone's own level (-1).
         */
        @JavascriptInterface public void setScreenBrightness(float level) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                android.view.WindowManager.LayoutParams params = getWindow().getAttributes();
                params.screenBrightness = level < 0 ? android.view.WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.min(1f, level);
                getWindow().setAttributes(params);
            });
        }

        /** Opens this app's page in the phone's Settings (where camera and location access can be turned on). */
        @JavascriptInterface public void openSettings() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", getPackageName(), null));
                    startActivity(intent);
                } catch (RuntimeException ignored) {
                    // No Settings app to open.
                }
            });
        }

        @JavascriptInterface public void cameraSet(String json) {
            try {
                JSONObject settings = new JSONObject(json);
                nativeCamera.set(settings.has("zoom") ? settings.getDouble("zoom") : null,
                        settings.has("torch") ? settings.getBoolean("torch") : null,
                        settings.has("flash") ? settings.getString("flash") : null,
                        settings.has("exposure") ? settings.getDouble("exposure") : null);
            } catch (JSONException ignored) {
                // Ignore malformed settings.
            }
        }

        /** x, y: a point in the page (CSS pixels). */
        @JavascriptInterface public void cameraFocus(double x, double y) {
            runOnUiThread(() -> {
                float density = getResources().getDisplayMetrics().density;
                View preview = nativeCamera.view;
                nativeCamera.focus(cameraView.getLeft() + (float) x * density - preview.getLeft(),
                        cameraView.getTop() + (float) y * density - preview.getTop());
            });
        }

        /** The page's camera area (CSS pixels): the preview fills exactly the photo's frame. */
        @JavascriptInterface public void cameraLayout(double x, double y, double width, double height) {
            if (!(width > 0 && height > 0)) return;
            runOnUiThread(() -> {
                float density = getResources().getDisplayMetrics().density;
                FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                        Math.round((float) width * density), Math.round((float) height * density), Gravity.TOP | Gravity.START);
                params.leftMargin = Math.round((float) x * density);
                params.topMargin = Math.round((float) y * density);
                nativeCamera.view.setLayoutParams(params);
                nativeCamera.view.post(nativeCamera::updateTransform);
            });
        }

        /** Shows the banner ad in the page's ad slot (CSS pixels); the page hides it when the slot goes away. */
        @JavascriptInterface public void adShow(double x, double y, double width, double height) {
            if (!(width > 0 && height > 0)) return;
            runOnUiThread(() -> showBanner(x, y, width, height));
        }

        // Pro by purchase (docs/geoziptag-app/BILLING_BRIDGE.md). The page feature-detects all three; each is answered once
        // through window.onBillingResult(callId, json).
        @JavascriptInterface public void billingQuery(String callId) {
            if (valid(ID, callId)) runOnUiThread(() -> billing().query(callId));
        }

        @JavascriptInterface public void billingBuy(String callId) {
            if (valid(ID, callId)) runOnUiThread(() -> billing().buy(callId));
        }

        @JavascriptInterface public void billingRestore(String callId) {
            if (valid(ID, callId)) runOnUiThread(() -> billing().restore(callId));
        }

        @JavascriptInterface public void adHide() {
            runOnUiThread(() -> { if (adSlot != null) adSlot.setVisibility(View.GONE); });
        }

        @JavascriptInterface public void cameraCapture(String id) {
            if (!valid(ID, id)) return;
            nativeCamera.capture(id);
        }

        @JavascriptInterface public void setVolumeShutter(boolean on) { volumeShutter = on; }

        // ---- Videos: the page sends the recording in base64 pieces; the app saves it to the gallery ----
        @JavascriptInterface public void videoBegin(String id, String filename) {
            if (!valid(ID, id) || !valid(VIDEO_NAME, filename)) return;
            storage.execute(() -> {
                try {
                    File folder = new File(getCacheDir(), "videos");
                    if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("No video folder");
                    File file = new File(folder, id);
                    videoParts.put(id, new Object[]{filename, file, new FileOutputStream(file)});
                } catch (IOException error) {
                    videoParts.remove(id);
                }
            });
        }

        @JavascriptInterface public void videoChunk(String id, String encoded) {
            if (id == null || encoded == null || encoded.length() > 4 * 1024 * 1024) return;
            storage.execute(() -> {
                Object[] part = videoParts.get(id);
                if (part == null) return;
                try { ((OutputStream) part[2]).write(Base64.decode(encoded, Base64.DEFAULT)); }
                catch (IOException | IllegalArgumentException error) { part[0] = null; }
            });
        }

        /** The attendance register as a CSV file, handed to the share sheet (Drive, WhatsApp, email, Files…). */
        @JavascriptInterface public void exportText(String action, String filename, String text) {
            if (!"share".equals(action) || !valid(CSV_NAME, filename)
                    || text == null || text.length() > MAX_PAYLOAD) return;
            storage.execute(() -> {
                File file = new File(CacheImageProvider.folder(MainActivity.this, "shared"), filename);
                try (OutputStream out = new FileOutputStream(file)) {
                    out.write(text.getBytes(StandardCharsets.UTF_8));
                    shareFile(CacheImageProvider.uriFor("shared", filename));
                } catch (IOException error) {
                    notifyUser("Could not export the register.");
                }
            });
        }

        /** action: "save" puts the video in the gallery, "share" opens the share sheet. */
        @JavascriptInterface public void videoEnd(String id, String action) {
            if (id == null) return;
            if ("share".equals(action)) {
                storage.execute(() -> {
                    Object[] part = videoParts.remove(id);
                    if (part == null || part[0] == null) return;
                    try {
                        ((OutputStream) part[2]).close();
                        File shared = new File(CacheImageProvider.folder(MainActivity.this, "shared"), (String) part[0]);
                        if (!((File) part[1]).renameTo(shared)) throw new IOException("Could not prepare the video");
                        shareFile(CacheImageProvider.uriFor("shared", (String) part[0]));
                    } catch (IOException error) {
                        notifyUser("Could not share the video.");
                    }
                });
                return;
            }
            storage.execute(() -> {
                Object[] part = videoParts.remove(id);
                if (part == null) return;
                String filename = (String) part[0];
                File file = (File) part[1];
                boolean ok = false;
                try {
                    ((OutputStream) part[2]).close();
                    if (filename != null && file.length() > 0) { saveVideo(filename, file); ok = true; }
                } catch (IOException | SecurityException error) {
                    notifyUser("Could not save the video.");
                } finally {
                    file.delete();
                }
                callPage("window.onVideoSaved && window.onVideoSaved(" + JSONObject.quote(filename == null ? "" : filename) + "," + ok + ")");
            });
        }

        @JavascriptInterface public boolean hasLocationAccess() {
            return hasLocationPermission();
        }

        @JavascriptInterface public void preparePhoneCamera(boolean withLocation) {
            nextPhoneMode = withLocation ? PHONE_WITH_LOCATION : PHONE_WITHOUT_LOCATION;
        }

        /** Deletes a photo (and its "-original" twin) that this app saved into Pictures/GeoZipTag. */
        @JavascriptInterface public void deletePhoto(String filename) {
            if (!valid(MEDIA_NAME, filename)) return;
            storage.execute(() -> {
                boolean ok = true;
                for (String name : new String[]{filename, filename.replace(".jpg", "-original.jpg")}) {
                    ok &= deleteSaved(name);
                }
                callPage("window.onPhotoDeleted && window.onPhotoDeleted(" + JSONObject.quote(filename) + "," + ok + ")");
            });
        }

        /**
         * Puts the stamp on a camera photo here instead of in the web view, which can take 10 s or more on some phones.
         * The page sends the stamp as the pixels of a transparent strip (base64 RGBA) and says where it goes and how to cut
         * the photo; the stamped JPEG is then served at /stamped-photo/ID.jpg and the page hears window.onStampedPhoto(id, ok).
         * options: {cx, cy, cw, ch (the crop of the upright photo), outW, outH, bandY, bandW, bandH, mirror, quality}
         */
        @JavascriptInterface public void composePhoto(String id, String options, String overlay) {
            if (!valid(ID, id) || options == null || overlay == null || overlay.length() > MAX_PAYLOAD) {
                callPage("window.onStampedPhoto && window.onStampedPhoto(" + JSONObject.quote(String.valueOf(id)) + ",false)");
                return;
            }
            stamping.execute(() -> {
                boolean ok = false;
                try {
                    byte[] jpeg = stampPhoto(id, new JSONObject(options), Base64.decode(overlay, Base64.DEFAULT));
                    synchronized (stampedPhotos) {
                        stampedPhotos.put(id, jpeg);
                        while (stampedPhotos.size() > 3) stampedPhotos.remove(stampedPhotos.keySet().iterator().next());
                    }
                    ok = true;
                } catch (IOException | JSONException | RuntimeException | OutOfMemoryError error) {
                    // The page then stamps this photo itself.
                }
                callPage("window.onStampedPhoto && window.onStampedPhoto(" + JSONObject.quote(id) + "," + ok + ")");
            });
        }

        /** Words to send along with the next share of this photo or video (its Google Maps link), as the caption in WhatsApp. */
        @JavascriptInterface public void setShareText(String filename, String text) {
            shareText = (valid(PHOTO_NAME, filename) || valid(VIDEO_NAME, filename)) && text != null && !text.isEmpty()
                    && text.length() <= 500 ? new String[]{filename, text} : null;
        }

        @JavascriptInterface public void exportPhoto(String action, String filename, String encoded) {
            if (!valid(PHOTO_NAME, filename)
                    || encoded == null || encoded.length() > MAX_PAYLOAD) {
                notifyUser("Could not export this photo.");
                return;
            }
            if (!"save".equals(action) && !"share".equals(action)) return;
            storage.execute(() -> {
                try {
                    byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
                    if (bytes.length < 3 || bytes[0] != (byte) 0xff || bytes[1] != (byte) 0xd8) {
                        throw new IOException("Invalid JPEG");
                    }
                    if ("share".equals(action)) {
                        File file = new File(CacheImageProvider.folder(MainActivity.this, "shared"), filename);
                        try (OutputStream out = new FileOutputStream(file)) { out.write(bytes); }
                        shareFile(CacheImageProvider.uriFor("shared", filename));
                    } else if (Build.VERSION.SDK_INT >= 29) {
                        saveToGallery(filename, bytes);
                    } else {
                        saveLegacy(filename, bytes);
                    }
                } catch (IOException | IllegalArgumentException | SecurityException error) {
                    notifyUser("Could not export the photo.");
                }
            });
        }

        /**
         * Looks up the address with the phone's built-in geocoder (free, no API key) and
         * answers through window.onPhoneAddress(requestId, address-or-null).
         */
        @JavascriptInterface public void reverseGeocode(String requestId, double lat, double lon) {
            if (!valid(ID, requestId)
                    || Double.isNaN(lat) || Double.isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
                return;
            }
            if (!Geocoder.isPresent()) {
                deliverAddress(requestId, null);
                return;
            }
            // English names with the phone's region, so stamps don't mix scripts with the rest of the text.
            Geocoder geocoder = new Geocoder(MainActivity.this,
                    new Locale("en", Locale.getDefault().getCountry()));
            if (Build.VERSION.SDK_INT >= 33) {
                geocoder.getFromLocation(lat, lon, 1, new Geocoder.GeocodeListener() {
                    @Override public void onGeocode(List<Address> addresses) {
                        deliverAddress(requestId, addresses.isEmpty() ? null : addresses.get(0));
                    }
                    @Override public void onError(String message) {
                        deliverAddress(requestId, null);
                    }
                });
            } else {
                lookups.execute(() -> {
                    Address address = null;
                    try {
                        List<Address> results = geocoder.getFromLocation(lat, lon, 1);
                        if (results != null && !results.isEmpty()) address = results.get(0);
                    } catch (IOException | IllegalArgumentException ignored) {
                        // No network or no geocoder backend: the page falls back to Photon.
                    }
                    deliverAddress(requestId, address);
                });
            }
        }

        /** Saves a report the page has already turned into a PDF (base64): to Downloads/GeoZipTag, or the share sheet before Android 10. */
        @JavascriptInterface public void saveReportPdf(String filename, String encoded) {
            if (filename == null || !filename.matches("[A-Za-z0-9_-]{1,100}\\.pdf")
                    || encoded == null || encoded.length() > MAX_PAYLOAD) {
                notifyUser("Could not save this report.");
                return;
            }
            storage.execute(() -> {
                try {
                    byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
                    if (bytes.length < 8 || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F') {
                        throw new IOException("Invalid PDF");
                    }
                    if (Build.VERSION.SDK_INT >= 29) {
                        savePdfToDownloads(filename, bytes);
                    } else {
                        File file = new File(CacheImageProvider.folder(MainActivity.this, "shared"), filename);
                        try (OutputStream out = new FileOutputStream(file)) { out.write(bytes); }
                        shareFile(CacheImageProvider.uriFor("shared", filename));
                    }
                } catch (IOException | IllegalArgumentException | SecurityException error) {
                    notifyUser("Could not save this report.");
                }
            });
        }

        @JavascriptInterface public void printReport(String html) {
            if (html == null || html.length() > MAX_PAYLOAD) {
                notifyUser("This report is too large. Use smaller photos.");
                return;
            }
            runOnUiThread(() -> showPrintDialog(html));
        }
    }

    private void deliverAddress(String requestId, Address address) {
        String payload = "null";
        if (address != null) {
            JSONObject json = new JSONObject();
            try {
                json.putOpt("featureName", address.getFeatureName());
                json.putOpt("thoroughfare", address.getThoroughfare());
                json.putOpt("subThoroughfare", address.getSubThoroughfare());
                json.putOpt("subLocality", address.getSubLocality());
                json.putOpt("locality", address.getLocality());
                json.putOpt("subAdminArea", address.getSubAdminArea());
                json.putOpt("adminArea", address.getAdminArea());
                json.putOpt("postalCode", address.getPostalCode());
                json.putOpt("countryName", address.getCountryName());
                json.putOpt("countryCode", address.getCountryCode());
                if (address.getMaxAddressLineIndex() >= 0) json.putOpt("addressLine", address.getAddressLine(0));
                payload = json.toString();
            } catch (JSONException ignored) {
                // Send no phone address; the page keeps the Photon result.
            }
        }
        callPage("window.onPhoneAddress && window.onPhoneAddress(" + JSONObject.quote(requestId) + "," + payload + ")");
    }

    /** {EXIF orientation, upright width, upright height} of a camera JPEG, read without decoding the picture. */
    private static int[] photoInfo(byte[] jpeg) {
        android.graphics.BitmapFactory.Options bounds = new android.graphics.BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        android.graphics.BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, bounds);
        int orientation = 1;
        try {
            orientation = new ExifInterface(new ByteArrayInputStream(jpeg)).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
        } catch (IOException | RuntimeException ignored) {
            // No orientation tag: the pixels are upright.
        }
        boolean swap = PhotoMath.swaps(orientation);
        return new int[]{orientation, swap ? bounds.outHeight : bounds.outWidth, swap ? bounds.outWidth : bounds.outHeight};
    }

    /** Cuts the photo to the crop, scales it to the output, lays the stamp strip over it and encodes the JPEG. */
    private byte[] stampPhoto(String id, JSONObject options, byte[] strip) throws IOException, JSONException {
        byte[] source;
        synchronized (nativePhotos) { source = nativePhotos.get(id); }
        if (source == null) throw new IOException("Photo not found");
        int outW = options.getInt("outW"), outH = options.getInt("outH");
        int bandY = options.getInt("bandY"), bandW = options.getInt("bandW"), bandH = options.getInt("bandH");
        float cx = (float) options.getDouble("cx"), cy = (float) options.getDouble("cy");
        float cw = (float) options.getDouble("cw"), ch = (float) options.getDouble("ch");
        int quality = Math.max(60, Math.min(98, options.optInt("quality", 92)));
        if (outW < 64 || outH < 64 || (long) outW * outH > 20_000_000L || cw < 1 || ch < 1
                || bandW != outW || bandH < 1 || bandY < 0 || bandY + bandH > outH
                || strip.length != bandW * bandH * 4) {
            throw new IOException("Bad stamp request");
        }
        int[] info = photoInfo(source);
        int orientation = info[0];
        boolean swap = PhotoMath.swaps(orientation);
        int uprightW = info[1], uprightH = info[2];
        if (cx < 0 || cy < 0 || cx + cw > uprightW + 1 || cy + ch > uprightH + 1) throw new IOException("Crop outside the photo");
        android.graphics.BitmapFactory.Options decode = new android.graphics.BitmapFactory.Options();
        decode.inSampleSize = PhotoMath.sampleSize(cw, ch, outW, outH);
        decode.inPreferredConfig = android.graphics.Bitmap.Config.ARGB_8888;
        android.graphics.Bitmap photo = android.graphics.BitmapFactory.decodeByteArray(source, 0, source.length, decode);
        if (photo == null) throw new IOException("Could not read the photo");
        int rawW = swap ? uprightH : uprightW, rawH = swap ? uprightW : uprightH;
        android.graphics.Bitmap out = android.graphics.Bitmap.createBitmap(outW, outH, android.graphics.Bitmap.Config.ARGB_8888);
        try {
            float[] m = PhotoMath.toOutput(orientation, rawW, rawH, photo.getWidth(), photo.getHeight(), cx, cy, cw, ch, outW, outH, options.optBoolean("mirror"));
            android.graphics.Matrix matrix = new android.graphics.Matrix();
            matrix.setValues(new float[]{m[0], m[1], m[2], m[3], m[4], m[5], 0, 0, 1});
            android.graphics.Canvas canvas = new android.graphics.Canvas(out);
            canvas.drawColor(0xff000000);
            android.graphics.Paint paint = new android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG | android.graphics.Paint.DITHER_FLAG);
            canvas.drawBitmap(photo, matrix, paint);
            photo.recycle();
            // The strip is RGBA, not premultiplied: build the ARGB pixels and let Android premultiply them.
            int[] pixels = new int[bandW * bandH];
            for (int i = 0, at = 0; i < pixels.length; i++, at += 4) {
                pixels[i] = ((strip[at + 3] & 0xff) << 24) | ((strip[at] & 0xff) << 16) | ((strip[at + 1] & 0xff) << 8) | (strip[at + 2] & 0xff);
            }
            android.graphics.Bitmap overlay = android.graphics.Bitmap.createBitmap(pixels, bandW, bandH, android.graphics.Bitmap.Config.ARGB_8888);
            canvas.drawBitmap(overlay, 0, bandY, null);
            overlay.recycle();
            java.io.ByteArrayOutputStream encoded = new java.io.ByteArrayOutputStream(Math.max(1 << 16, outW * outH / 4));
            if (!out.compress(android.graphics.Bitmap.CompressFormat.JPEG, quality, encoded)) throw new IOException("Could not encode");
            return encoded.toByteArray();
        } finally {
            out.recycle();
        }
    }

    private void savePdfToDownloads(String filename, byte[] bytes) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/GeoZipTag");
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("Could not open Downloads");
        boolean complete = false;
        try {
            write(uri, bytes);
            values.clear();
            values.put(MediaStore.MediaColumns.IS_PENDING, 0);
            if (getContentResolver().update(uri, values, null, null) != 1) {
                throw new IOException("Could not finish saving");
            }
            complete = true;
            notifyUser("Saved to Downloads/GeoZipTag.");
        } finally {
            if (!complete) getContentResolver().delete(uri, null, null);
        }
    }

    private void saveToGallery(String filename, byte[] bytes) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, filename);
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/GeoZipTag");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("Could not open gallery");
        boolean complete = false;
        try {
            write(uri, bytes);
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (getContentResolver().update(uri, values, null, null) != 1) {
                throw new IOException("Could not finish saving");
            }
            complete = true;
            savedPhotos.put(filename, uri);
            rememberSaved(filename, uri);
            showSaved();
        } finally {
            if (!complete) getContentResolver().delete(uri, null, null);
        }
    }

    /** Remembers where a photo went in the gallery (the 60 most recent), so it can be deleted after a restart. */
    private void rememberSaved(String filename, Uri uri) {
        android.content.SharedPreferences prefs = getSharedPreferences("savedPhotos", MODE_PRIVATE);
        android.content.SharedPreferences.Editor editor = prefs.edit().putString(filename, uri.toString());
        java.util.TreeSet<String> names = new java.util.TreeSet<>(prefs.getAll().keySet());
        names.add(filename);
        while (names.size() > 60) editor.remove(names.pollFirst());   // names sort by their timestamp
        editor.apply();
    }

    // A photo that was never saved (or is already gone) counts as deleted.
    private boolean deleteSaved(String filename) {
        synchronized (pendingLegacySaves) {
            for (int i = pendingLegacySaves.size() - 1; i >= 0; i--) {
                if (filename.equals(pendingLegacySaves.get(i)[0])) pendingLegacySaves.remove(i);
            }
        }
        boolean ok = true;
        Uri uri = savedPhotos.remove(filename);
        if (uri == null) {
            // A photo from an earlier session: its gallery entry was remembered on disk.
            String stored = getSharedPreferences("savedPhotos", MODE_PRIVATE).getString(filename, null);
            if (stored != null) uri = Uri.parse(stored);
        }
        getSharedPreferences("savedPhotos", MODE_PRIVATE).edit().remove(filename).apply();
        if (uri != null) {
            try { getContentResolver().delete(uri, null, null); }
            catch (SecurityException | IllegalArgumentException error) { ok = false; }
        }
        if (Build.VERSION.SDK_INT < 29
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED) {
            File file = new File(new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "GeoZipTag"), filename);
            if (file.exists()) {
                if (file.delete()) MediaScannerConnection.scanFile(this, new String[]{file.getAbsolutePath()}, null, null);
                else ok = false;
            }
        }
        return ok;
    }

    /** Saves a finished video into Pictures/GeoZipTag next to the photos. */
    private void saveVideo(String filename, File source) throws IOException {
        String mime = filename.endsWith(".webm") ? "video/webm" : "video/mp4";
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Video.Media.DISPLAY_NAME, filename);
            values.put(MediaStore.Video.Media.MIME_TYPE, mime);
            values.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/GeoZipTag");
            values.put(MediaStore.Video.Media.IS_PENDING, 1);
            Uri uri = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IOException("Could not open the gallery");
            boolean complete = false;
            try (InputStream in = new FileInputStream(source); OutputStream out = getContentResolver().openOutputStream(uri)) {
                if (out == null) throw new IOException("Could not write the video");
                byte[] buffer = new byte[256 * 1024];
                for (int read; (read = in.read(buffer)) > 0; ) out.write(buffer, 0, read);
                out.close();
                values.clear();
                values.put(MediaStore.Video.Media.IS_PENDING, 0);
                getContentResolver().update(uri, values, null, null);
                complete = true;
                savedPhotos.put(filename, uri);
                rememberSaved(filename, uri);
                notifyUser("Video saved");
            } finally {
                if (!complete) getContentResolver().delete(uri, null, null);
            }
        } else {
            if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                notifyUser("Allow storage access to save videos.");
                throw new IOException("No storage access");
            }
            File folder = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "GeoZipTag");
            if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Could not create the folder");
            File target = new File(folder, filename);
            try (InputStream in = new FileInputStream(source); OutputStream out = new FileOutputStream(target)) {
                byte[] buffer = new byte[256 * 1024];
                for (int read; (read = in.read(buffer)) > 0; ) out.write(buffer, 0, read);
            }
            MediaScannerConnection.scanFile(this, new String[]{target.getAbsolutePath()}, new String[]{mime}, null);
            notifyUser("Video saved");
        }
    }

    // Android 8-9: write into Pictures/GeoZipTag directly once storage access is granted.
    private void saveLegacy(String filename, byte[] bytes) throws IOException {
        if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            synchronized (pendingLegacySaves) { pendingLegacySaves.add(new Object[]{filename, bytes}); }
            runOnUiThread(() -> {
                if (storageRequested) return;
                storageRequested = true;
                requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, STORAGE_ACCESS);
            });
            return;
        }
        File folder = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "GeoZipTag");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Could not create the photo folder");
        File file = new File(folder, filename);
        try (OutputStream out = new FileOutputStream(file)) { out.write(bytes); }
        MediaScannerConnection.scanFile(this, new String[]{file.getAbsolutePath()}, new String[]{"image/jpeg"}, null);
        showSaved();
    }

    // One short toast per photo (replacing the previous one), with the folder named the first time.
    private void showSaved() {
        String text = savedOnce ? "Saved" : "Saved to Pictures/GeoZipTag";
        savedOnce = true;
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) return;
            if (saveToast != null) saveToast.cancel();
            saveToast = Toast.makeText(this, text, Toast.LENGTH_SHORT);
            saveToast.show();
        });
    }

    private void write(Uri uri, byte[] bytes) throws IOException {
        try (OutputStream out = getContentResolver().openOutputStream(uri, "w")) {
            if (out == null) throw new IOException("Could not open destination");
            out.write(bytes);
        }
    }

    private void createPhotoDocument(String filename, byte[] bytes) {
        if (pendingDocument != null) return;
        pendingDocument = bytes;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/jpeg").putExtra(Intent.EXTRA_TITLE, filename);
        try { startActivityForResult(intent, SAVE_DOCUMENT); }
        catch (ActivityNotFoundException error) {
            pendingDocument = null;
            notifyUser("No photo save location is available.");
        }
    }

    private void shareFile(Uri uri) {
        runOnUiThread(() -> {
            String path = uri.getPath() == null ? "" : uri.getPath();
            Intent share = new Intent(Intent.ACTION_SEND).setType(path.endsWith(".mp4") ? "video/mp4"
                    : path.endsWith(".webm") ? "video/webm" : path.endsWith(".csv") ? "text/csv"
                    : path.endsWith(".pdf") ? "application/pdf" : "image/jpeg");
            share.putExtra(Intent.EXTRA_STREAM, uri);
            String[] words = shareText;   // only for the file it was set for, and only once
            shareText = null;
            if (words != null && words[0].equals(uri.getLastPathSegment())) share.putExtra(Intent.EXTRA_TEXT, words[1]);
            share.setClipData(ClipData.newRawUri("Photo", uri));
            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try { startActivity(Intent.createChooser(share, "Share photo")); }
            catch (ActivityNotFoundException error) { notifyUser("Sharing is unavailable."); }
        });
    }

    private void showPrintDialog(String html) {
        if (reportView != null) reportView.destroy();
        reportView = new WebView(this);
        reportView.getSettings().setAllowFileAccess(false);
        reportView.getSettings().setAllowContentAccess(false);
        reportView.getSettings().setBlockNetworkLoads(true);
        reportView.setWebViewClient(new WebViewClient() {
            private boolean printed;
            @Override public void onPageFinished(WebView view, String url) {
                if (printed || view != reportView || isFinishing()) return;
                printed = true;
                PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                if (manager == null) { notifyUser("Printing is unavailable."); return; }
                manager.print("GeoZiptag report", view.createPrintDocumentAdapter("GeoZiptag report"),
                        new PrintAttributes.Builder().build());
            }
        });
        reportView.loadDataWithBaseURL("https://" + HOST + "/report", html, "text/html", "UTF-8", null);
    }

    private void removeExpiredCache() {
        long cutoff = System.currentTimeMillis() - 86400000L;
        for (String folder : new String[]{"captured", "shared"}) {
            File[] files = CacheImageProvider.folder(this, folder).listFiles();
            if (files == null) continue;
            for (File file : files) if (file.lastModified() < cutoff) file.delete();
        }
    }

    private void notifyUser(String message) {
        runOnUiThread(() -> {
            if (!isFinishing()) Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
        });
    }

    @Override public void onBackPressed() {
        handleBack();
    }

    // Back first closes a sheet or leaves the photo view; otherwise it asks before exiting.
    private void handleBack() {
        cameraView.evaluateJavascript("window.closeGeoStampDialog && window.closeGeoStampDialog()", value -> {
            if (!"true".equals(value)) confirmExit();
        });
    }

    private void confirmExit() {
        if (isFinishing() || isDestroyed()) return;
        if (exitDialog != null && exitDialog.isShowing()) return;
        int theme = R.style.ExitDialog;
        exitDialog = new AlertDialog.Builder(this, theme != 0 ? theme : android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Exit GeoZiptag?")
                .setMessage("Photos you took are already saved.")
                .setPositiveButton("Exit", (dialog, which) -> finish())
                .setNegativeButton("Cancel", null)
                .show();
    }

    /** Volume up/down take a photo while the camera is on screen (Settings > Volume buttons). */
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        int key = event.getKeyCode();
        if (volumeShutter && nativeCamera != null && nativeCamera.isRunning()
                && (key == KeyEvent.KEYCODE_VOLUME_UP || key == KeyEvent.KEYCODE_VOLUME_DOWN)) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                callPage("window.onHardwareShutter && window.onHardwareShutter()");
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    private void startAds() {
        if (adsStarted || isFinishing() || isDestroyed()) return;
        adsStarted = true;
        new Thread(() -> MobileAds.initialize(this, status -> { })).start();
    }

    private void showBanner(double x, double y, double width, double height) {
        if (isFinishing() || isDestroyed()) return;
        startAds();
        float density = getResources().getDisplayMetrics().density;
        if (adSlot == null) {
            adSlot = new FrameLayout(this);
            banner = new AdView(this);
            banner.setAdSize(AdSize.BANNER);   // 320 x 50, centred in the slot
            banner.setAdUnitId(BuildConfig.ADMOB_BANNER_ID);
            adSlot.addView(banner, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
            root.addView(adSlot);
            banner.loadAd(new AdRequest.Builder().build());
        }
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                Math.round((float) width * density), Math.round((float) height * density), Gravity.TOP | Gravity.START);
        params.leftMargin = Math.round((float) x * density);
        params.topMargin = Math.round((float) y * density);
        adSlot.setLayoutParams(params);
        adSlot.setVisibility(View.VISIBLE);
    }

    private BillingBridge billing;

    private BillingBridge billing() {
        if (billing == null) {
            billing = new BillingBridge(this, (callId, json) ->
                    callPage("window.onBillingResult && window.onBillingResult(" + JSONObject.quote(callId) + "," + JSONObject.quote(json) + ")"));
        }
        return billing;
    }

    private void callPage(String script) {
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed()) cameraView.evaluateJavascript(script, null);
        });
    }

    @Override protected void onPause() {
        if (banner != null) banner.pause();
        if (splash != null) splash.pause();
        nativeCamera.pause();
        cameraView.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        cameraView.onResume();
        nativeCamera.resume();
        if (splash != null) splash.resume();
        if (banner != null) banner.resume();
        runOtaCheck(false);
    }

    @Override protected void onDestroy() {
        if (exitDialog != null) exitDialog.dismiss();
        finishImagePicker(null);
        storage.shutdown();
        lookups.shutdownNow();
        updates.shutdownNow();
        if (reportView != null) reportView.destroy();
        nativeCamera.release();
        if (banner != null) banner.destroy();
        if (billing != null) billing.end();
        cameraView.removeJavascriptInterface("AndroidHost");
        cameraView.destroy();
        super.onDestroy();
    }
}
