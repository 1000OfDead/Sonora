package com.sonora.player;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.view.KeyEvent;

/**
 * Receives hardware & wireless Bluetooth (AVRCP / TWS / BLE Audio / HID) media button events
 * even when Sonora is paused in the background or the screen is off.
 */
public class MediaButtonIntentReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (!Intent.ACTION_MEDIA_BUTTON.equals(intent.getAction())) return;

        KeyEvent event = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                event = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent.class);
            } else {
                event = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
            }
        } catch (Exception ignored) {}
        if (event == null) return;

        int code = MusicService.resolveEffectiveMediaKeyCode(event);
        SharedPreferences sp = context.getSharedPreferences(
                SonoraWidgetProvider.WIDGET_PREFS,
                Context.MODE_PRIVATE
        );
        if (!sp.getBoolean("hp_buttons_enabled", true)) {
            MusicService.recordHeadsetSignalStatic(
                    context,
                    MusicService.describeKeyCodeShort(code) + " (выкл)",
                    "MediaButtonReceiver"
            );
            return;
        }

        MusicService active = MusicService.getActiveInstance();
        if (active != null) {
            active.dispatchHardwareMediaKeyEvent(event, "MediaButtonReceiver");
            if (isOrderedBroadcast()) {
                try { abortBroadcast(); } catch (Exception ignored) {}
            }
            return;
        }

        // Cold-start service on actionable playback keys when a saved queue exists
        if (event.getRepeatCount() > 0 || (event.getFlags() & KeyEvent.FLAG_CANCELED) != 0) {
            return;
        }
        if (event.getAction() != KeyEvent.ACTION_DOWN && event.getAction() != KeyEvent.ACTION_UP) {
            return;
        }
        boolean wakeableKey = (code == KeyEvent.KEYCODE_HEADSETHOOK
                || code == KeyEvent.KEYCODE_MEDIA_PLAY
                || code == KeyEvent.KEYCODE_MEDIA_PAUSE
                || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                || code == KeyEvent.KEYCODE_MEDIA_NEXT
                || code == KeyEvent.KEYCODE_MEDIA_SKIP_FORWARD
                || code == KeyEvent.KEYCODE_MEDIA_PREVIOUS
                || code == KeyEvent.KEYCODE_MEDIA_SKIP_BACKWARD
                || code == KeyEvent.KEYCODE_MUSIC);
        if (!wakeableKey) return;

        String savedQueue = sp.getString("queueJson", "");
        if (savedQueue == null || savedQueue.isEmpty() || "[]".equals(savedQueue)) {
            return;
        }

        try {
            Intent svcIntent = new Intent(context, MusicService.class);
            svcIntent.setAction(MusicService.ACTION_MEDIA_BUTTON_WAKE);
            svcIntent.putExtra(Intent.EXTRA_KEY_EVENT, event);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svcIntent);
            } else {
                context.startService(svcIntent);
            }
            if (isOrderedBroadcast()) {
                try { abortBroadcast(); } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}
    }
}
