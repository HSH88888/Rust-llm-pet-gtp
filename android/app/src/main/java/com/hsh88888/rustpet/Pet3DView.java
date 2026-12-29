package com.hsh88888.rustpet;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.util.Log;
import android.view.View;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Three.js 마을 화면 — v3.0.0 에서 순수 러스트 GLES 렌더러를 대신한다.
 *
 * <p>`assets/pet3d.html`(+ core/town/works/fun/solar.js · three.min.js)을 오프라인으로 열고,
 * 러스트 엔진이 만든 월드 스냅샷 JSON 을 {@link #push(String)} 로 넘긴다. 화면 쪽(60fps)이
 * 로봇·놀이기구·손짓을 그리고, 탭·건물 실내·1인칭은 JS 가 판단해 {@link Listener} 로 알린다.</p>
 *
 * <p>예전 `PetGlView`(GLES)와 같은 자리에 끼워 넣을 수 있게, HUD 가 쓰던
 * eye/interior/overlay/buildingInfo 상태를 이 클래스가 들고 있다.</p>
 */
public class Pet3DView extends FrameLayout implements PetHud.Glue {

    public interface Listener {
        void onPick(int petIndex);
        void onCable(int index);

        void onBuilding(int buildingIndex);

        void onScreenTap();
    }

    private static final String TAG = "Pet3D";

    private WebView web;
    private Listener listener;
    private long handle;
    private String lastJson = "";

    private volatile String overlay = "";
    private volatile String buildingInfo = "";
    private volatile int eyePet = -1;
    private volatile int interior = -1;
    private volatile boolean pageReady = false;
    /** 효과음 상태 — 페이지가 늦게 떠도 ready 에서 한 번 더 전한다(v4.2.1). */
    private volatile boolean soundOn = true;
    /** v5.9.13 — 🌙 야경 모드 상태(페이지가 늦게 떠도 ready 에서 한 번 더 전한다). */
    private volatile boolean nightOn = false;
    // Only the UI thread owns the transfer and its WebView generation.
    private int pageGeneration;
    private boolean sceneSent, scenePending;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    public Pet3DView(Context context) {
        super(context);
        setBackgroundColor(Color.rgb(220, 236, 246));
        web = new WebView(context);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setTextZoom(100);
        web.setBackgroundColor(Color.rgb(220, 236, 246));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setFocusable(false);
        web.setFocusableInTouchMode(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                pageGeneration++;
                pageReady = sceneSent = scenePending = false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                sendScene();
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    Log.w(TAG, m.message() + " @" + m.lineNumber());
                }
                return true;
            }
        });
        addView(web, new FrameLayout.LayoutParams(
                LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        web.loadUrl("file:///android_asset/pet3d.html");
    }

    public void setListener(Listener l) {
        this.listener = l;
    }

    /** 호환 — JS 화면은 핸들을 직접 쓰지 않는다. */
    public void setHandle(long h) {
        this.handle = h;
    }

    // ------------------------------------------------------------ Java → JS

    private void js(final String code) {
        if (web == null) return;
        post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.evaluateJavascript(code, null);
                } catch (Exception e) {
                    Log.w(TAG, "JS 호출 실패: " + e.getMessage());
                }
            }
        });
    }

    /** JSON 문자열을 JS 문자열 리터럴로 이스케이프한다 — 무거운 장면은 백그라운드 스레드에서 부른다. */
    static String quote(String s) {
        StringBuilder b = new StringBuilder(s.length() + 16);
        b.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        b.append('"');
        return b.toString();
    }

    /** Retry on the next world snapshot until the current page accepts the frames. */
    private void sendScene() {
        if (!pageReady || sceneSent || scenePending) return;
        final int generation = pageGeneration;
        try {
            String sc = NativePet.nativeScene();
            if (sc == null || sc.isEmpty()) return;
            scenePending = true;
            web.evaluateJavascript("!!(window.PetApp && PetApp.chest(" + quote(sc) + "))", result -> {
                if (generation != pageGeneration) return;
                scenePending = false;
                sceneSent = "true".equals(result);
            });
        } catch (RuntimeException e) {
            scenePending = false;
            Log.w(TAG, "LED frame transfer failed", e);
        }
    }

    /** 월드 스냅샷(JSON) 을 화면에 넘긴다. */
    public void push(String json) {
        if (json == null || json.isEmpty()) return;
        pushQuoted(json, quote(json));
    }

    /**
     * push() 와 같지만 미리 이스케이프한 문자열을 그대로 쓴다 — 이스케이프(장면 전체를 훑는
     * 비용)를 호출한 백그라운드 스레드에서 끝내고 UI 스레드에는 evaluateJavascript 만 남긴다.
     */
    public void pushQuoted(String json, String quoted) {
        if (json == null || json.isEmpty() || quoted == null) return;
        lastJson = json;
        if (!pageReady) return;
        sendScene();
        js("window.PetApp && PetApp.push(" + quoted + ")");
    }

    @Override
    public void setEye(int petIndex) {
        eyePet = petIndex;
        js("window.PetApp && PetApp.setEye(" + petIndex + ")");
    }

    @Override
    public int eyePet() {
        return eyePet;
    }

    @Override
    public boolean eyeOn() {
        return eyePet >= 0;
    }

    @Override
    public int enterBuilding(int index) {
        interior = index;
        buildingInfo = "";
        js("window.PetApp && PetApp.enterBuilding(" + index + ")");
        return index;
    }

    @Override
    public void exitBuilding() {
        interior = -1;
        buildingInfo = "";
        js("window.PetApp && PetApp.exitInterior()");
    }

    @Override
    public boolean inBuilding() {
        return interior >= 0;
    }

    public int interiorIndex() {
        return interior;
    }

    @Override
    public String buildingInfo(int index) {
        return buildingInfo;
    }

    @Override
    public String overlay() {
        return overlay;
    }

    @Override
    public void haesol() { js("window.PetApp && PetApp.look('east')"); }
    public void destination(String key) { js("window.PetApp && PetApp.look(" + org.json.JSONObject.quote(key) + ")"); }

    @Override
    public void home() {
        js("window.PetApp && PetApp.home()");
    }

    /** 효과음 켜기/끄기 — WebAudio 쪽(PetApp.setSound)에 그대로 전한다(v4.2.1). */
    public void setSound(boolean on) {
        soundOn = on;
        js("window.PetApp && PetApp.setSound(" + on + ")");
    }

    /** v5.9.13 — 🌙 야경 모드 켜기/끄기 — 페이지 쪽(PetApp.setNightMode)에 그대로 전한다. */
    public void setNight(boolean on) {
        nightOn = on;
        js("window.PetApp && PetApp.setNightMode(" + on + ")");
    }

    public void onResume() {
        if (web != null) {
            web.onResume();
            js("window.PetApp && PetApp.resume()");
        }
    }

    public void onPause() {
        if (web != null) {
            js("window.PetApp && PetApp.pause()");
            web.onPause();
        }
    }

    // ------------------------------------------------------------ JS → Java

    private class Bridge {
        @JavascriptInterface
        public void ready() {
            post(() -> {
                pageReady = true;
                sendScene();
                if (!lastJson.isEmpty()) push(lastJson);
                js("window.PetApp && PetApp.setSound(" + soundOn + ")");
                js("window.PetApp && PetApp.setNightMode(" + nightOn + ")");
            });
        }

        @JavascriptInterface
        public void cableArrived(int index) {
            post(() -> { if (listener != null) listener.onCable(index); });
        }

        @JavascriptInterface
        public void pick(int index) {
            if (listener != null) listener.onPick(index);
        }

        @JavascriptInterface
        public void building(int index) {
            if (listener != null) listener.onBuilding(index);
        }

        @JavascriptInterface
        public void screenTap() {
            if (listener != null) listener.onScreenTap();
        }

        @JavascriptInterface
        public void overlay(String line) {
            if (line != null) overlay = line;
        }

        @JavascriptInterface
        public void buildingInfo(String text) {
            if (text != null) buildingInfo = text;
        }

        @JavascriptInterface
        public void error(String message) {
            Log.w(TAG, "화면 오류: " + message);
        }

        @JavascriptInterface
        public void eyeChanged(int index) {
            eyePet = index;
        }
    }
}
