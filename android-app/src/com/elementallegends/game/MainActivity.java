package com.elementallegends.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * ELEMENTAL LEGENDS — Android shell.
 *
 * The game itself is the WebGL build in assets/ (index.html + js/ + vendor/).
 * ES modules cannot be loaded from file:// in a WebView, so every request for
 * the fake origin https://el.game/ is served straight out of the APK by
 * shouldInterceptRequest(): no local HTTP server, no androidx, no network.
 * localStorage (the save system) works because the origin is stable.
 */
public class MainActivity extends Activity {

    private static final String BASE = "https://el.game/";

    private WebView web;
    private volatile boolean inGame = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN
                | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.BLACK);
        getWindow().setNavigationBarColor(Color.BLACK);

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                return serveAsset(req.getUrl());
            }
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);              // localStorage = save system
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setBlockNetworkLoads(false);
        WebView.setWebContentsDebuggingEnabled(true);
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        addContentView(web, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        web.addJavascriptInterface(new Bridge(), "ElAndroid");
        hideSystemUi();
        web.loadUrl(BASE + "index.html");
    }

    // ------------------------------------------------------------- assets

    private WebResourceResponse serveAsset(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.isEmpty()) path = "/index.html";
        if (path.endsWith("/")) path = path + "index.html";
        while (path.startsWith("/")) path = path.substring(1);
        if (path.contains("..") || path.contains("\\")) return emptyResponse();
        try {
            InputStream in = getAssets().open(path);
            String mime = mimeFor(path);
            return new WebResourceResponse(mime, isText(mime) ? "UTF-8" : null, in);
        } catch (IOException e) {
            return emptyResponse();
        }
    }

    private WebResourceResponse emptyResponse() {
        return new WebResourceResponse("text/plain", "UTF-8",
                new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeFor(String path) {
        int i = path.lastIndexOf('.');
        String ext = i >= 0 ? path.substring(i + 1).toLowerCase() : "";
        switch (ext) {
            case "html": case "htm": return "text/html";
            case "js": case "mjs":   return "text/javascript";
            case "css":              return "text/css";
            case "json":             return "application/json";
            case "png":              return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "gif":              return "image/gif";
            case "svg":              return "image/svg+xml";
            case "webp":             return "image/webp";
            case "ico":              return "image/x-icon";
            case "woff":             return "font/woff";
            case "woff2":            return "font/woff2";
            case "ttf":              return "font/ttf";
            case "wasm":             return "application/wasm";
            case "map":              return "application/json";
            default:                 return "application/octet-stream";
        }
    }

    private static boolean isText(String mime) {
        return mime.startsWith("text/") || mime.equals("text/javascript")
                || mime.equals("application/json");
    }

    // ------------------------------------------------------------- bridge

    /** Exposed to the page as window.ElAndroid. */
    public class Bridge {
        @JavascriptInterface
        public void setInGame(final boolean v) {
            inGame = v;
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                Vibrator vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (vib == null || !vib.hasVibrator()) return;
                int dur = Math.max(5, Math.min(800, ms));
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vib.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vib.vibrate(dur);
                }
            } catch (Throwable ignored) {
                // vibration is a nicety, never fatal
            }
        }
    }

    // ------------------------------------------------------------- system

    private void hideSystemUi() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    /** Back = pause menu while playing, background the app anywhere else. */
    @Override
    public void onBackPressed() {
        if (inGame && web != null) {
            web.evaluateJavascript(
                    "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));'ok'", null);
            return;
        }
        moveTaskToBack(true);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        hideSystemUi();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
