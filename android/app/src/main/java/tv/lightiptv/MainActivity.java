package tv.lightiptv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;

import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.Tracks;
import androidx.media3.common.VideoSize;
import androidx.media3.common.text.Cue;
import androidx.media3.common.text.CueGroup;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.CaptionStyleCompat;
import androidx.media3.ui.SubtitleView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * LightIPTV on Android TV. The web app (assets/www, the same files as the webOS app) draws every screen in a
 * transparent WebView; video plays in ExoPlayer on a SurfaceView underneath. The page talks to the player through
 * window.AndroidPlayer (below) and gets events back through window.__nv(type, data) and keys through window.__key(code).
 */
@androidx.annotation.OptIn(markerClass = androidx.media3.common.util.UnstableApi.class)
public class MainActivity extends Activity {
    // keyCodes the web app expects (webOS values)
    private static final int JS_OK = 13, JS_BACK = 461, JS_RED = 403, JS_GREEN = 404, JS_YELLOW = 405, JS_BLUE = 406,
            JS_PLAY = 415, JS_PAUSE = 19, JS_STOP = 413, JS_FF = 417, JS_RW = 412, JS_CHUP = 33, JS_CHDN = 34, JS_OPTIONS = 1000;
    private static final long LONG_PRESS_MS = 600;

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private ExoPlayer player;
    private SubtitleView subtitles;
    private boolean readySent, textOn;
    private long okDownAt;
    private boolean okLongSent;
    private OffsetTextRenderer offsetText; // embedded subtitle timing shift (OffsetTextRenderer)
    // subtitle look, in the webOS service units the page sends (see STYLE_ROWS in app.js)
    private int fontSize = 2, lgColor = 2, position = 2, bgOpacity = 0;
    private static final String TAG = "LightIPTV";
    private AspectRatioFrameLayout frame;
    private float videoRatio = 16f / 9f;
    private String aspect = "auto"; // auto, 169, 43, fill (set by the page)
    private String prefLang = "tr"; // the page's preferred language (two letters) and whether subtitles turn on
    private boolean prefSubs = true;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        SurfaceView surface = new SurfaceView(this);
        subtitles = new SubtitleView(this);
        subtitles.setApplyEmbeddedStyles(false);
        subtitles.setApplyEmbeddedFontSizes(false);
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0)
            WebView.setWebContentsDebuggingEnabled(true); // debug builds only: chrome://inspect over adb
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        ViewGroup.LayoutParams full = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        frame = new AspectRatioFrameLayout(this); // keeps the picture's shape; 16:9 / 4:3 / fill on request
        frame.addView(surface, full);
        root.addView(frame, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        root.addView(subtitles, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        applyStyle();

        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setAllowCrossProtocolRedirects(true)
                .setUserAgent("Mozilla/5.0 (Linux; Android TV) LightIPTV");
        // Our own text renderer so embedded subtitles can be pulled earlier (negative sync); see OffsetTextRenderer.
        androidx.media3.exoplayer.DefaultRenderersFactory renderers =
                new androidx.media3.exoplayer.DefaultRenderersFactory(this) {
            @Override
            protected void buildTextRenderers(android.content.Context context,
                    androidx.media3.exoplayer.text.TextOutput output, Looper outputLooper,
                    int extensionRendererMode, java.util.ArrayList<androidx.media3.exoplayer.Renderer> out) {
                offsetText = new OffsetTextRenderer(output, outputLooper);
                out.add(offsetText);
            }
        };
        player = new ExoPlayer.Builder(this, renderers)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(new DefaultDataSource.Factory(this, http)))
                .build();
        player.setVideoSurfaceView(surface);
        player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon()
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()); // the page turns subtitles on
        player.addListener(listener);
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0)
            player.addAnalyticsListener(new androidx.media3.exoplayer.util.EventLogger());

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowUniversalAccessFromFileURLs(true); // the page (file://) calls the provider's API directly, as on webOS
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setUseWideViewPort(true); // honour <meta viewport width=1920>: the layout is made for 1920x1080
        s.setLoadWithOverviewMode(true);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.addJavascriptInterface(new Bridge(), "AndroidPlayer");
        web.loadUrl("file:///android_asset/www/index.html");
        web.requestFocus();
        // Standby: close the app, so waking the box shows its own home screen instead of LightIPTV.
        registerReceiver(screenOff, new android.content.IntentFilter(Intent.ACTION_SCREEN_OFF));
        HomeOnWake.start(this); // the same for every app on the box, also after reboots
    }

    private final android.content.BroadcastReceiver screenOff = new android.content.BroadcastReceiver() {
        @Override public void onReceive(android.content.Context c, Intent i) { finishAndRemoveTask(); }
    };

    // ---------------------------------------------------------------- page -> player
    private class Bridge {
        @JavascriptInterface public void load(String url) { main.post(() -> start(url)); }
        @JavascriptInterface public void prefs(String lang, boolean subs) { main.post(() -> { prefLang = lang; prefSubs = subs; }); }
        @JavascriptInterface public void play() { main.post(() -> player.play()); }
        @JavascriptInterface public void pause() { main.post(() -> player.pause()); }
        @JavascriptInterface public void seek(long ms) { main.post(() -> player.seekTo(Math.max(0, ms))); }
        @JavascriptInterface public void stop() { main.post(MainActivity.this::stopPlayer); }
        @JavascriptInterface public void selectAudio(int i) { main.post(() -> select(C.TRACK_TYPE_AUDIO, i)); }
        @JavascriptInterface public void media(String method, String json) { main.post(() -> mediaCall(method, json)); }
        @JavascriptInterface public void editText(String id, String value, boolean password, String hint) {
            main.post(() -> showEditor(id, value, password, hint));
        }
        @JavascriptInterface public void exit() { main.post(MainActivity.this::finish); }
        @JavascriptInterface public void aspect(String mode) { main.post(() -> { aspect = mode; applyAspect(); }); }
    }

    private void start(String url) {
        readySent = false;
        cueLogs = 0;
        textOn = false;
        if (offsetText != null) offsetText.setOffsetUs(0); // sync is per-video
        subtitles.setCues(null);
        MediaItem.Builder item = new MediaItem.Builder().setUri(Uri.parse(url));
        if (url.matches("(?i).*\\.m3u8(\\?.*)?$")) item.setMimeType(MimeTypes.APPLICATION_M3U8);
        // Choose audio and subtitles before loading: a text track switched on later only shows after the
        // already-buffered part (up to ~50 s). Preferred language dub, else English; subtitles in that language.
        player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon()
                .clearOverridesOfType(C.TRACK_TYPE_AUDIO).clearOverridesOfType(C.TRACK_TYPE_TEXT)
                .setPreferredAudioLanguages(prefLang, "en")
                .setPreferredTextLanguage(prefLang)
                .setSelectUndeterminedTextLanguage(false)
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, !prefSubs).build());
        textOn = prefSubs;
        player.setMediaItem(item.build());
        player.prepare();
        player.play();
        tick();
    }

    private void stopPlayer() {
        player.stop();
        player.clearMediaItems();
        subtitles.setCues(null);
        main.removeCallbacks(ticker);
    }

    /** The webOS com.webos.media subtitle calls the page already makes, done with ExoPlayer. */
    private void mediaCall(String method, String json) {
        JSONObject p;
        try { p = new JSONObject(json == null ? "{}" : json); } catch (Exception e) { p = new JSONObject(); }
        Log.i(TAG, "media " + method + " " + p);
        switch (method) {
            case "setSubtitleEnable":
                textOn = p.optBoolean("enable");
                player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon()
                        .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, !textOn).build());
                if (!textOn) subtitles.setCues(null);
                else selectDefaultText(); // ExoPlayer shows no text track unless one is chosen
                break;
            case "selectTrack":
                if ("text".equals(p.optString("type"))) { textOn = true; select(C.TRACK_TYPE_TEXT, p.optInt("index")); }
                break;
            case "setSubtitleFontSize": fontSize = p.optInt("fontSize", 2); applyStyle(); break;
            case "setSubtitleColor": lgColor = p.optInt("color", 2); applyStyle(); break;
            case "setSubtitlePosition": position = p.optInt("position", 2); applyStyle(); break;
            case "setSubtitleBackgroundOpacity": bgOpacity = p.optInt("bgOpacity", 0); applyStyle(); break;
            case "setSubtitleSync": // our renderer shifts both ways; negative pulls earlier, positive delays
                if (offsetText != null) offsetText.setOffsetUs(p.optInt("sync", 0) * 1000L);
                break;
            default: break; // setSubtitleBackgroundColor: always black here
        }
    }

    /** Picks the i-th track of a type, counting across groups in file order (same order as LG's track index). */
    private void select(int type, int index) {
        if (selectedIndex(type) == index) return; // already playing that one: nothing to reload
        int n = 0;
        for (Tracks.Group g : player.getCurrentTracks().getGroups()) {
            if (g.getType() != type) continue;
            for (int t = 0; t < g.length; t++, n++) {
                if (n != index) continue;
                Log.i(TAG, "select type=" + type + " index=" + index + " " + g.getTrackFormat(t).sampleMimeType + " " + g.getTrackFormat(t).language + " supported=" + g.isTrackSupported(t));
                player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon()
                        .setTrackTypeDisabled(type, false)
                        .setOverrideForType(new TrackSelectionOverride(g.getMediaTrackGroup(), t)).build());
                // a newly enabled text track has no buffered samples: reload from here so it shows at once
                if (type == C.TRACK_TYPE_TEXT && player.getPlaybackState() == Player.STATE_READY) player.seekTo(player.getCurrentPosition());
                return;
            }
        }
    }

    private int selectedIndex(int type) {
        int n = 0;
        for (Tracks.Group g : player.getCurrentTracks().getGroups()) {
            if (g.getType() != type) continue;
            for (int t = 0; t < g.length; t++, n++) if (g.isTrackSelected(t) && !player.getTrackSelectionParameters().disabledTrackTypes.contains(type)) return n;
        }
        return -1;
    }

    /** "Subtitles (default)": the file's default-flagged text track, else the first one. */
    private void selectDefaultText() {
        if (selectedIndex(C.TRACK_TYPE_TEXT) >= 0) return; // the preferred-language track is already on
        int n = 0, pick = -1;
        for (Tracks.Group g : player.getCurrentTracks().getGroups()) {
            if (g.getType() != C.TRACK_TYPE_TEXT) continue;
            for (int t = 0; t < g.length; t++, n++) {
                if (pick < 0) pick = n;
                if ((g.getTrackFormat(t).selectionFlags & C.SELECTION_FLAG_DEFAULT) != 0) { select(C.TRACK_TYPE_TEXT, n); return; }
            }
        }
        if (pick >= 0) select(C.TRACK_TYPE_TEXT, pick);
    }

    // ---------------------------------------------------------------- player -> page
    private final Player.Listener listener = new Player.Listener() {
        @Override public void onPlaybackStateChanged(int st) {
            if (st == Player.STATE_BUFFERING) emit("waiting", null);
            else if (st == Player.STATE_READY && !readySent) {
                readySent = true;
                JSONObject d = time();
                put(d, "mediaId", "exo");
                emit("loadedmetadata", d);
            } else if (st == Player.STATE_ENDED) emit("ended", time());
        }
        @Override public void onIsPlayingChanged(boolean playing) {
            JSONObject d = time();
            put(d, "paused", !playing && !player.getPlayWhenReady());
            emit(playing ? "playing" : "pause", d);
            frame.setKeepScreenOn(playing); // a bare SurfaceView does not do this itself (PlayerView would); stops the screensaver mid-film
            if (playing) tick();
        }
        @Override public void onPlayerError(PlaybackException e) { emit("error", null); }
        @Override public void onTracksChanged(Tracks tracks) {
            JSONArray audio = new JSONArray();
            for (Tracks.Group g : tracks.getGroups()) {
                if (g.getType() != C.TRACK_TYPE_AUDIO) continue;
                for (int t = 0; t < g.length; t++) {
                    Format f = g.getTrackFormat(t);
                    JSONObject a = new JSONObject();
                    put(a, "language", f.language == null ? "" : f.language);
                    put(a, "label", f.label == null ? "" : f.label);
                    put(a, "enabled", g.isTrackSelected(t));
                    audio.put(a);
                }
            }
            JSONArray text = new JSONArray(); // file order = the index selectTrack uses
            for (Tracks.Group g : tracks.getGroups()) {
                if (g.getType() != C.TRACK_TYPE_TEXT) continue;
                for (int t = 0; t < g.length; t++) {
                    Format f = g.getTrackFormat(t);
                    JSONObject x = new JSONObject();
                    put(x, "language", f.language == null ? "" : f.language);
                    put(x, "label", f.label == null ? "" : f.label);
                    put(x, "forced", (f.selectionFlags & C.SELECTION_FLAG_FORCED) != 0);
                    put(x, "selected", textOn && g.isTrackSelected(t)); // the menu marks the one showing
                    text.put(x);
                }
            }
            JSONObject d = new JSONObject();
            put(d, "audio", audio);
            put(d, "text", text);
            emit("tracks", d);
        }
        @Override public void onVideoSizeChanged(VideoSize v) {
            if (v.width > 0 && v.height > 0) { videoRatio = v.width * v.pixelWidthHeightRatio / v.height; applyAspect(); }
        }
        @Override public void onCues(CueGroup group) {
            if (cueLogs++ < 40) Log.i(TAG, "cues n=" + group.cues.size() + " textOn=" + textOn + (group.cues.isEmpty() ? "" : " bitmap=" + (group.cues.get(0).bitmap != null)));
            if (!textOn) return;
            List<Cue> fixed = new ArrayList<>();
            for (Cue c : group.cues) fixed.add(c.text == null ? c : c.buildUpon().setText(fixTurkish(c.text.toString())).build());
            subtitles.setCues(fixed); // timing (both directions) is handled by OffsetTextRenderer
        }
    };

    private final Runnable ticker = this::tick;
    private void tick() {
        main.removeCallbacks(ticker);
        if (player.getMediaItemCount() == 0) return;
        emit("timeupdate", time());
        if (player.isPlaying()) main.postDelayed(ticker, 250);
    }

    private JSONObject time() {
        JSONObject d = new JSONObject();
        long dur = player.getDuration();
        put(d, "t", Math.max(0, player.getCurrentPosition()) / 1000.0);
        put(d, "d", dur == C.TIME_UNSET ? JSONObject.NULL : dur / 1000.0);
        return d;
    }

    private void emit(String type, JSONObject data) {
        web.evaluateJavascript("window.__nv&&__nv('" + type + "'," + (data == null ? "null" : data.toString()) + ")", null);
    }

    private static void put(JSONObject o, String k, Object v) { try { o.put(k, v); } catch (Exception ignored) { } }

    private int cueLogs;

    private void applyAspect() {
        switch (aspect) {
            case "169": frame.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT); frame.setAspectRatio(16f / 9f); break;
            case "43": frame.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT); frame.setAspectRatio(4f / 3f); break;
            case "fill": frame.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_ZOOM); frame.setAspectRatio(videoRatio); break;
            default: frame.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT); frame.setAspectRatio(videoRatio);
        }
    }

    // ---------------------------------------------------------------- subtitles
    private static final int[] COLORS = new int[6]; // index = LG service colour value
    static {
        COLORS[2] = 0xFFFFFFFF; COLORS[5] = 0xFFC8C8C8; COLORS[0] = 0xFFFFE04A;
        COLORS[3] = 0xFF5FD35F; COLORS[4] = 0xFF5AA9FF; COLORS[1] = 0xFFFF5A5A;
    }
    private static final float[] SIZES = {0.040f, 0.047f, 0.055f, 0.066f, 0.080f};
    private static final float[] BOTTOM = {0.02f, 0.05f, 0.08f, 0.12f, 0.17f, 0.23f, 0.30f};

    private void applyStyle() {
        int alpha = bgOpacity >= 255 ? 255 : bgOpacity >= 128 ? 115 : 158; // default / semi-transparent / black, as in the page overlay
        int fg = COLORS[Math.max(0, Math.min(5, lgColor))];
        subtitles.setStyle(new CaptionStyleCompat(fg, Color.argb(alpha, 0, 0, 0), Color.TRANSPARENT,
                CaptionStyleCompat.EDGE_TYPE_NONE, Color.BLACK, null));
        subtitles.setFractionalTextSize(SIZES[Math.max(0, Math.min(4, fontSize))]);
        subtitles.setBottomPaddingFraction(BOTTOM[Math.max(0, Math.min(6, position))]);
    }

    /** Turkish saved through Windows-1252 shows ý þ ð Ý Þ Ð for ı ş ğ İ Ş Ğ (same rule as fixTurkish in subs.js). */
    static String fixTurkish(String t) {
        if (!t.matches("(?s).*[ýþðÝÞÐ].*")) return t;
        if (!t.matches("(?s).*([çöüÇÖÜ]|(?iu)\\b(bir|ve|bu|ne|için|değil)\\b).*")) return t;
        return t.replace('ý', 'ı').replace('þ', 'ş').replace('ð', 'ğ').replace('Ý', 'İ').replace('Þ', 'Ş').replace('Ð', 'Ğ');
    }

    // ---------------------------------------------------------------- keys
    private void key(int code) { web.evaluateJavascript("window.__key&&__key(" + code + ")", null); }

    /** A native text dialog for a page field: the TV keyboard works with a real EditText. */
    private void showEditor(String id, String value, boolean password, String hint) {
        android.widget.EditText edit = new android.widget.EditText(this);
        edit.setSingleLine(true);
        edit.setText(value);
        edit.setSelection(edit.getText().length());
        edit.setHint(hint);
        edit.setInputType(password
                ? android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
                : android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        edit.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
        final boolean[] done = {false};
        android.app.AlertDialog dlg = new android.app.AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle(hint).setView(edit)
                .setPositiveButton(android.R.string.ok, (d, w) -> { done[0] = true; edited(id, edit.getText().toString()); })
                .setNegativeButton(android.R.string.cancel, null)
                .create();
        dlg.setOnDismissListener(d -> { if (!done[0]) edited(id, null); });
        edit.setOnEditorActionListener((v, action, ev) -> { done[0] = true; edited(id, edit.getText().toString()); dlg.dismiss(); return true; });
        dlg.getWindow().setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        dlg.show();
        edit.requestFocus();
    }

    private void edited(String id, String value) {
        web.evaluateJavascript("window.__edited&&__edited(" + JSONObject.quote(id) + "," + (value == null ? "null" : JSONObject.quote(value)) + ")", null);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN;
        // OK: a short press is OK, holding it opens the options menu (many Android TV remotes have no colour keys)
        if ((k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER || k == KeyEvent.KEYCODE_NUMPAD_ENTER)) {
            if (down) {
                if (e.getRepeatCount() == 0) { okDownAt = e.getEventTime(); okLongSent = false; }
                else if (!okLongSent && e.getEventTime() - okDownAt >= LONG_PRESS_MS) { okLongSent = true; key(JS_OPTIONS); }
            } else if (!okLongSent) key(JS_OK);
            return true;
        }
        int js;
        switch (k) {
            case KeyEvent.KEYCODE_BACK: js = JS_BACK; break;
            case KeyEvent.KEYCODE_PROG_RED: js = JS_RED; break;
            case KeyEvent.KEYCODE_PROG_GREEN: js = JS_GREEN; break;
            case KeyEvent.KEYCODE_PROG_YELLOW: js = JS_YELLOW; break;
            case KeyEvent.KEYCODE_PROG_BLUE: js = JS_BLUE; break;
            case KeyEvent.KEYCODE_MENU: js = JS_OPTIONS; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: js = player.isPlaying() ? JS_PAUSE : JS_PLAY; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY: js = JS_PLAY; break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: js = JS_PAUSE; break;
            case KeyEvent.KEYCODE_MEDIA_STOP: js = JS_STOP; break;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: js = JS_FF; break;
            case KeyEvent.KEYCODE_MEDIA_REWIND: js = JS_RW; break;
            case KeyEvent.KEYCODE_CHANNEL_UP: case KeyEvent.KEYCODE_PAGE_UP: js = JS_CHUP; break;
            case KeyEvent.KEYCODE_CHANNEL_DOWN: case KeyEvent.KEYCODE_PAGE_DOWN: js = JS_CHDN; break;
            default: return super.dispatchKeyEvent(e); // arrows, letters and volume go the normal way
        }
        if (down && (e.getRepeatCount() == 0 || k != KeyEvent.KEYCODE_BACK)) key(js);
        return true;
    }

    // ---------------------------------------------------------------- lifecycle
    @Override protected void onNewIntent(Intent i) { // opened again from the launcher: home cards, like webOS relaunch
        super.onNewIntent(i);
        web.evaluateJavascript("document.dispatchEvent(new Event('webOSRelaunch'))", null);
    }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onStop() { // leave the player and free the stream, as webOS does in the background
        web.evaluateJavascript("window.__appHidden&&__appHidden()", null);
        stopPlayer();
        super.onStop();
    }
    @Override protected void onDestroy() {
        try { unregisterReceiver(screenOff); } catch (IllegalArgumentException ignored) { }
        player.release(); web.destroy(); super.onDestroy();
    }

    @Override public void onBackPressed() { key(JS_BACK); } // only reached if a key event slipped past dispatchKeyEvent
}
