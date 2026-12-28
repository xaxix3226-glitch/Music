package com.coda.player;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.view.KeyEvent;

import org.json.JSONObject;

/** Keeps the app alive while music plays, with notification, lock screen and headset controls. */
public class PlayerService extends Service {
    private static final String CHANNEL = "playback";
    private static final int NOTIFICATION = 1;

    private static PlayerService running;
    private static JSONObject latest = new JSONObject();
    private static boolean starting;

    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaSession session;
    private PowerManager.WakeLock wakeLock;
    private int presses;

    private final Runnable pressesDone = () -> {
        if (presses == 1) MainActivity.send("toggle", 0);
        else MainActivity.headset(Math.min(presses, 3));
        presses = 0;
    };

    private final BroadcastReceiver unplugged = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            MainActivity.send("unplugged", 0);
        }
    };

    private final AudioDeviceCallback devices = new AudioDeviceCallback() {
        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] added) {
            for (AudioDeviceInfo device : added) {
                if (device.getType() == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) {
                    main.postDelayed(() -> MainActivity.send("bluetooth", 0), 1500);
                    return;
                }
            }
        }
    };

    static void update(Context context, String json) {
        try {
            latest = new JSONObject(json);
        } catch (Exception e) {
            return;
        }
        if (running != null) {
            running.show();
        } else if (latest.optBoolean("playing") && !starting) {
            starting = true;
            try {
                context.startForegroundService(new Intent(context, PlayerService.class));
            } catch (RuntimeException e) {
                starting = false; // Android refuses starts from the background.
            }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
        starting = false;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Playback", NotificationManager.IMPORTANCE_LOW);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        wakeLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "coda:playback");
        wakeLock.setReferenceCounted(false);

        session = new MediaSession(this, "Coda");
        session.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                MainActivity.send("play", 0);
            }

            @Override
            public void onPause() {
                MainActivity.send("pause", 0);
            }

            @Override
            public void onStop() {
                MainActivity.send("pause", 0);
            }

            @Override
            public void onSkipToNext() {
                MainActivity.send("next", 0);
            }

            @Override
            public void onSkipToPrevious() {
                MainActivity.send("previous", 0);
            }

            @Override
            public void onSeekTo(long position) {
                MainActivity.send("seek", position / 1000.0);
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean onMediaButtonEvent(Intent intent) {
                KeyEvent key = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                if (key == null) return super.onMediaButtonEvent(intent);
                int code = key.getKeyCode();
                // Count presses of the single headset button: once, twice or three times.
                if (code == KeyEvent.KEYCODE_HEADSETHOOK || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                    if (key.getAction() == KeyEvent.ACTION_DOWN && key.getRepeatCount() == 0) {
                        presses++;
                        main.removeCallbacks(pressesDone);
                        main.postDelayed(pressesDone, 400);
                    }
                    return true;
                }
                return super.onMediaButtonEvent(intent);
            }
        });
        session.setActive(true);

        registerReceiver(unplugged, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        getSystemService(AudioManager.class).registerAudioDeviceCallback(devices, main);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (action != null) MainActivity.send(action, 0);
        show();
        return START_NOT_STICKY;
    }

    private PendingIntent command(String action, int code) {
        return PendingIntent.getService(this, code, new Intent(this, PlayerService.class).setAction(action),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification.Action button(int icon, String label, String action, int code) {
        return new Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(this, icon), label, command(action, code)).build();
    }

    private void show() {
        boolean playing = latest.optBoolean("playing");
        long duration = (long) (latest.optDouble("duration", 0) * 1000);
        long position = (long) (latest.optDouble("position", 0) * 1000);
        String artId = latest.optString("artId");
        android.graphics.Bitmap art = null;
        if (!artId.isEmpty()) {
            try {
                art = new Library(this).thumbnail(Long.parseLong(artId), 512);
            } catch (NumberFormatException ignored) {
                // Not a device song.
            }
        }

        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, latest.optString("title"))
                .putString(MediaMetadata.METADATA_KEY_ARTIST, latest.optString("artist"))
                .putString(MediaMetadata.METADATA_KEY_ALBUM, latest.optString("album"))
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duration);
        if (art != null) metadata.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        session.setMetadata(metadata.build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, position,
                        playing ? (float) latest.optDouble("speed", 1) : 0f)
                .build());

        String next = latest.optString("next");
        Notification.Builder builder = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(latest.optString("title"))
                .setContentText(latest.optString("artist"))
                .setSubText(next.isEmpty() ? null : "Next: " + next)
                .setLargeIcon(art)
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
                        PendingIntent.FLAG_IMMUTABLE))
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(playing)
                .addAction(button(android.R.drawable.ic_media_previous, "Previous", "previous", 1))
                .addAction(playing
                        ? button(android.R.drawable.ic_media_pause, "Pause", "pause", 2)
                        : button(android.R.drawable.ic_media_play, "Play", "play", 3))
                .addAction(button(android.R.drawable.ic_media_next, "Next", "next", 4))
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));
        startForeground(NOTIFICATION, builder.build());

        if (playing) wakeLock.acquire(6 * 60 * 60 * 1000L);
        else if (wakeLock.isHeld()) wakeLock.release();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = null;
        main.removeCallbacksAndMessages(null);
        unregisterReceiver(unplugged);
        getSystemService(AudioManager.class).unregisterAudioDeviceCallback(devices);
        if (wakeLock.isHeld()) wakeLock.release();
        session.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
