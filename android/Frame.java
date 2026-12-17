package org.homeframe.display;

import android.app.Activity;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.*;
import java.net.URL;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import javax.net.ssl.*;

public final class Frame extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://home.frame/";
    private static final String SERVER = "https://SERVER_ADDRESS:8743/";
    private SSLSocketFactory sockets;
    private String token;

    private void connect() throws Exception {
        KeyStore keys = KeyStore.getInstance(KeyStore.getDefaultType());
        keys.load(null);
        try (InputStream in = getAssets().open("server.crt")) {
            keys.setCertificateEntry("frame", CertificateFactory.getInstance("X.509").generateCertificate(in));
        }
        TrustManagerFactory tm = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        tm.init(keys);
        SSLContext tls = SSLContext.getInstance("TLS");
        tls.init(null, tm.getTrustManagers(), null);
        sockets = tls.getSocketFactory();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(openFileInput("frame.key")))) {
            token = r.readLine();
        }
    }

    private WebResourceResponse serve(String url) {
        if (!url.startsWith(ORIGIN)) return error();
        String path = url.substring(ORIGIN.length());
        try {
            if (path.matches("status|album|photo/[0-9a-f]{24}")) {
                HttpsURLConnection c = (HttpsURLConnection)new URL(SERVER + path).openConnection();
                c.setSSLSocketFactory(sockets);
                c.setConnectTimeout(5000);
                c.setReadTimeout(18000);
                c.setUseCaches(false);
                c.setInstanceFollowRedirects(false);
                c.setRequestProperty("Authorization", "Bearer " + token);
                if (c.getResponseCode() != 200) { c.disconnect(); return error(); }
                return new WebResourceResponse(path.startsWith("photo/") ? "image/jpeg" : "application/json",
                    null, c.getInputStream());
            }
            if (path.matches("[a-z0-9-]+\\.(html|css|js|jpg|woff2|svg)")) {
                String type = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ? "text/css"
                    : path.endsWith(".js") ? "application/javascript" : path.endsWith(".svg") ? "image/svg+xml"
                    : path.endsWith(".woff2") ? "font/woff2" : "image/jpeg";
                return new WebResourceResponse(type, null, getAssets().open(path));
            }
        } catch (Exception e) {
            android.util.Log.w("HomeFrame", e.getClass().getSimpleName());
        }
        return error();
    }
    private WebResourceResponse error() {
        return new WebResourceResponse("text/plain", "UTF-8", 503, "Unavailable", null,
            new ByteArrayInputStream(new byte[0]));
    }
    private void openFrameo() {
        Intent stock = new Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_HOME)
            .setPackage("net.frameo.frame")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(stock);
        } catch (ActivityNotFoundException | SecurityException e) {
            android.widget.Toast.makeText(this, "Frameo is unavailable", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    @Override public void onBackPressed() {
        if (web != null) web.evaluateJavascript("closePanel()", null);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try { connect(); } catch (Exception e) {
            android.widget.Toast.makeText(this, "Frame pairing needed", android.widget.Toast.LENGTH_LONG).show();
            finish(); return;
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xff10161c);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                return serve(req.getUrl().toString());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if ((ORIGIN + "open-frameo").equals(url)) openFrameo();
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN + "index.html");
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
    @Override protected void onPause() { if (web != null) web.pauseTimers(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.resumeTimers(); }
    @Override protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }
}
