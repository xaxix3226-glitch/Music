package com.coda.player;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

/** Shows the web app, and connects it to the phone's music, notification and buttons. */
public class MainActivity extends Activity {
    private static final String HOST = "coda.app.local";
    private static final int PICK_FILES = 1;
    private static final int PERMISSIONS = 2;

    private static WeakReference<MainActivity> current = new WeakReference<>(null);
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private Library library;

    /** Passes a notification or headset event to the web app. */
    static void send(String action, double value) {
        MainActivity activity = current.get();
        if (activity == null) return;
        activity.run("window.__codaMedia && window.__codaMedia('" + action + "'," + value + ")");
    }

    static void headset(int presses) {
        MainActivity activity = current.get();
        if (activity == null) return;
        activity.run("window.__codaHeadsetPress && window.__codaHeadsetPress(" + presses + ")");
    }

    private void run(String script) {
        main.post(() -> web.evaluateJavascript(script, null));
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        current = new WeakReference<>(this);
        library = new Library(this);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#111113"));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#111113"));
        root.addView(web);
        // Keep content clear of the status bar, navigation bar and keyboard.
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        // Music must keep playing with the screen off.
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.addJavascriptInterface(new Bridge(), "CodaNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                return HOST.equals(url.getHost()) ? serve(url.getPath()) : null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (HOST.equals(request.getUrl().getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                } catch (ActivityNotFoundException ignored) {
                    // No browser installed.
                }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                String accept = String.join(",", params.getAcceptTypes());
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(accept.contains("audio") ? "audio/*" : accept.contains("image") ? "image/*" : "*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(intent, PICK_FILES);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        web.loadUrl("https://" + HOST + "/index.html");
        askPermissions();
    }

    /** The built web app comes from assets; songs and covers come from the phone. */
    private WebResourceResponse serve(String path) {
        try {
            if (path.startsWith("/device/audio/")) {
                // WebView applies any byte range itself, so always hand it the whole file.
                return library.audio(Long.parseLong(path.substring("/device/audio/".length())));
            }
            if (path.startsWith("/device/art/")) {
                return library.art(Long.parseLong(path.substring("/device/art/".length())));
            }
            if (path.equals("/")) path = "/index.html";
            InputStream in = getAssets().open("web" + path);
            return new WebResourceResponse(mime(path), null, in);
        } catch (IOException | RuntimeException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null,
                    new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private String audioPermission() {
        return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_AUDIO
                : Manifest.permission.READ_EXTERNAL_STORAGE;
    }

    private boolean hasAccess() {
        return checkSelfPermission(audioPermission()) == PackageManager.PERMISSION_GRANTED;
    }

    private void askPermissions() {
        List<String> wanted = new ArrayList<>();
        if (!hasAccess()) wanted.add(audioPermission());
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            wanted.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!wanted.isEmpty()) requestPermissions(wanted.toArray(new String[0]), PERMISSIONS);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (code == PERMISSIONS && hasAccess()) run("window.__codaLibraryChanged && window.__codaLibraryChanged()");
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK_FILES || fileCallback == null) return;
        Uri[] picked = null;
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                picked = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < picked.length; i++) picked[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) {
                picked = new Uri[] {data.getData()};
            }
        }
        fileCallback.onReceiveValue(picked);
        fileCallback = null;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.__codaBack ? window.__codaBack() : false", handled -> {
            // Leave without stopping the music.
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        if (current.get() == this) {
            current.clear();
            stopService(new Intent(this, PlayerService.class));
        }
        web.destroy();
        super.onDestroy();
    }

    /** Called from JavaScript, away from the main thread. */
    private class Bridge {
        @JavascriptInterface
        public String listSongs() {
            return hasAccess() ? library.list() : "[]";
        }

        @JavascriptInterface
        public boolean hasLibraryAccess() {
            return hasAccess();
        }

        @JavascriptInterface
        public void requestLibraryAccess() {
            main.post(() -> {
                if (!hasAccess()) askPermissions();
            });
        }

        @JavascriptInterface
        public void updatePlayback(String json) {
            main.post(() -> PlayerService.update(getApplicationContext(), json));
        }

        @JavascriptInterface
        public boolean saveFile(String name, String mimeType, String base64) {
            return library.save(name, mimeType, base64) != null;
        }

        @JavascriptInterface
        public void shareFile(String name, String mimeType, String base64) {
            Uri saved = library.save(name, mimeType, base64);
            if (saved == null) return;
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType(mimeType);
            intent.putExtra(Intent.EXTRA_STREAM, saved);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            main.post(() -> startActivity(Intent.createChooser(intent, null)));
        }

        @JavascriptInterface
        public void shareText(String text) {
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("text/plain");
            intent.putExtra(Intent.EXTRA_TEXT, text);
            main.post(() -> startActivity(Intent.createChooser(intent, null)));
        }
    }
}
