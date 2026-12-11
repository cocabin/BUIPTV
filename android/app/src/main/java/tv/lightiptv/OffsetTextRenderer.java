package tv.lightiptv;

import android.os.Handler;
import android.os.Looper;

import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.text.Cue;
import androidx.media3.common.text.CueGroup;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.decoder.DecoderInputBuffer;
import androidx.media3.exoplayer.BaseRenderer;
import androidx.media3.exoplayer.FormatHolder;
import androidx.media3.exoplayer.RendererCapabilities;
import androidx.media3.exoplayer.text.TextOutput;
import androidx.media3.extractor.text.CueDecoder;
import androidx.media3.extractor.text.CuesWithTiming;

import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Altyazi zamanlamasini (sync) her iki yone de kaydirabilen metin renderer'i.
 *
 * ExoPlayer'in hazir TextRenderer'i final oldugu ve satirlari yalnizca sunum
 * zamani gelince verdigi icin, geriden gelen gomulu bir altyaziyi one alamiyoruz.
 * Media3 1.3+ altyaziyi cikarma aninda cozumleyip "application/x-media3-cues"
 * ornekleri olarak akisa koyuyor; bu ornekler ses/video gibi ONDEN tamponlaniyor.
 * Burada ornekleri tampondan okuyup kendimiz saklıyor, gercek konuma gore
 * offsetUs kadar kaydirarak (negatif = one alma, pozitif = geciktirme) ciziyoruz.
 */
@UnstableApi
final class OffsetTextRenderer extends BaseRenderer {

    private static final long KEEP_PAST_US = 90_000_000L; // bellek siniri: gecmis satirlari bu kadar tut

    private final TextOutput output;
    private final Handler outputHandler;
    private final CueDecoder decoder = new CueDecoder();
    private final FormatHolder formatHolder = new FormatHolder();
    private final DecoderInputBuffer buffer =
            new DecoderInputBuffer(DecoderInputBuffer.BUFFER_REPLACEMENT_MODE_NORMAL);
    private final List<Group> groups = new ArrayList<>();

    private volatile long offsetUs; // sync; negatif = altyaziyi one al
    private boolean inputStreamEnded;
    private List<Cue> shown = Collections.emptyList();

    OffsetTextRenderer(TextOutput output, Looper outputLooper) {
        super(C.TRACK_TYPE_TEXT);
        this.output = output;
        this.outputHandler = new Handler(outputLooper);
    }

    /** sync, mikrosaniye. Negatif deger altyaziyi one ceker. */
    void setOffsetUs(long us) {
        offsetUs = us;
    }

    @Override
    public String getName() {
        return "OffsetTextRenderer";
    }

    @Override
    public int supportsFormat(Format format) {
        // Media3 altyaziyi cikarma aninda cozumleyince izler bu tiple gelir.
        return MimeTypes.APPLICATION_MEDIA3_CUES.equals(format.sampleMimeType)
                ? RendererCapabilities.create(C.FORMAT_HANDLED)
                : RendererCapabilities.create(C.FORMAT_UNSUPPORTED_TYPE);
    }

    @Override
    protected void onStreamChanged(Format[] formats, long startPositionUs, long offsetUs,
            androidx.media3.exoplayer.source.MediaSource.MediaPeriodId mediaPeriodId) {
        flush();
    }

    @Override
    protected void onPositionReset(long positionUs, boolean joining) {
        flush();
    }

    @Override
    protected void onDisabled() {
        flush();
    }

    private void flush() {
        groups.clear();
        inputStreamEnded = false;
        emit(Collections.emptyList(), 0);
    }

    @Override
    public void render(long positionUs, long elapsedRealtimeUs) {
        // Tampondaki tum yeni ornekleri oku ve sakla (ileriye dogru tamponlanmis olanlar dahil).
        while (!inputStreamEnded) {
            buffer.clear();
            int result = readSource(formatHolder, buffer, 0);
            if (result == C.RESULT_NOTHING_READ) break;
            if (result == C.RESULT_FORMAT_READ) continue;
            if (buffer.isEndOfStream()) { inputStreamEnded = true; break; }
            buffer.flip();
            ByteBuffer data = buffer.data;
            if (data == null) continue;
            long sampleTimeUs = buffer.timeUs;
            byte[] bytes = new byte[data.remaining()];
            data.get(bytes);
            CuesWithTiming c = decoder.decode(sampleTimeUs, bytes);
            long start = c.startTimeUs != C.TIME_UNSET ? c.startTimeUs : sampleTimeUs;
            long end = c.endTimeUs != C.TIME_UNSET ? c.endTimeUs
                    : (c.durationUs != C.TIME_UNSET && start != C.TIME_UNSET ? start + c.durationUs : C.TIME_UNSET);
            groups.add(new Group(start, end, c.cues));
        }
        Collections.sort(groups);

        // Gercek konumu offset kadar kaydirip o anda gosterilecek satiri sec.
        long t = positionUs - offsetUs;
        List<Cue> active = Collections.emptyList();
        for (int i = groups.size() - 1; i >= 0; i--) {
            Group g = groups.get(i);
            if (g.start <= t && (g.end == C.TIME_UNSET || t < g.end)) { active = g.cues; break; }
        }
        if (!active.equals(shown)) { shown = active; emit(active, positionUs); }

        // Cok gerilerde kalan satirlari at (bellek).
        long keepBefore = positionUs - KEEP_PAST_US;
        for (int i = groups.size() - 1; i >= 0; i--) {
            Group g = groups.get(i);
            if (g.end != C.TIME_UNSET && g.end < keepBefore) groups.remove(i);
        }
    }

    @Override
    public boolean isReady() {
        return true; // subtitles never gate playback readiness (like Media3's own TextRenderer)
    }

    @Override
    public boolean isEnded() {
        return inputStreamEnded;
    }

    private void emit(List<Cue> cues, long timeUs) {
        CueGroup group = new CueGroup(cues, timeUs);
        outputHandler.post(() -> output.onCues(group));
    }

    private static final class Group implements Comparable<Group> {
        final long start, end;
        final List<Cue> cues;
        Group(long start, long end, List<Cue> cues) { this.start = start; this.end = end; this.cues = cues; }
        @Override public int compareTo(Group o) { return Long.compare(start, o.start); }
    }
}
