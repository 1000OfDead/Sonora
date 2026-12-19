package com.sonora.player;

import org.json.JSONException;
import org.json.JSONObject;

public class TrackItem {
    public String id;
    public String uri;
    public String fileName;
    public String title;
    public String artist;
    public String album;
    public String folder;
    public long durationMs;
    public long sizeBytes;
    public long dateAdded; // Unix timestamp in seconds
    public long albumId;
    public String artUrl;
    public boolean isBundled;
    public String lyrics;
    public String lyricsSource;

    public TrackItem() {}

    public JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("id", id != null ? id : "");
            o.put("uri", uri != null ? uri : "");
            o.put("fileName", fileName != null ? fileName : "");
            o.put("title", title != null ? title : "Неизвестный трек");
            o.put("artist", artist != null ? artist : "Неизвестный исполнитель");
            o.put("album", album != null ? album : "Офлайн медиатека");
            o.put("folder", folder != null ? folder : "Музыка");
            o.put("durationMs", durationMs);
            o.put("sizeBytes", sizeBytes);
            o.put("dateAdded", dateAdded);
            o.put("albumId", albumId);
            o.put("artUrl", artUrl != null ? artUrl : "");
            o.put("isBundled", isBundled);
            if (lyrics != null && !lyrics.isEmpty()) {
                o.put("lyrics", lyrics);
            }
            if (lyricsSource != null && !lyricsSource.isEmpty()) {
                o.put("lyricsSource", lyricsSource);
            }
        } catch (JSONException ignored) {}
        return o;
    }

    public static TrackItem fromJson(JSONObject o) {
        TrackItem t = new TrackItem();
        if (o == null) return t;
        t.id = o.optString("id", "");
        t.uri = o.optString("uri", "");
        t.fileName = o.optString("fileName", "");
        t.title = o.optString("title", "Неизвестный трек");
        t.artist = o.optString("artist", "Неизвестный исполнитель");
        t.album = o.optString("album", "");
        t.folder = o.optString("folder", "Музыка");
        t.durationMs = o.optLong("durationMs", 0L);
        t.sizeBytes = o.optLong("sizeBytes", 0L);
        t.dateAdded = o.optLong("dateAdded", 0L);
        t.albumId = o.optLong("albumId", -1L);
        t.artUrl = o.optString("artUrl", "");
        t.isBundled = o.optBoolean("isBundled", false);
        t.lyrics = o.optString("lyrics", "");
        t.lyricsSource = o.optString("lyricsSource", "");
        return t;
    }
}
