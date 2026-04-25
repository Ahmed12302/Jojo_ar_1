package com.jojo14.app;

import android.app.Service;
import android.content.Intent;
import android.os.IBinder;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.content.Context;
import androidx.core.app.NotificationCompat;

public class CallService extends Service {
    private MediaPlayer mediaPlayer;
    private static final int CALL_NOTIFICATION_ID = 1001;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent.getAction();
        if (action != null) {
            if (action.equals("PLAY_INCOMING_SOUND")) {
                playIncomingSound();
            } else if (action.equals("PLAY_OUTGOING_SOUND")) {
                playOutgoingSound();
            } else if (action.equals("STOP_SOUND")) {
                stopSoundPlayback();
            }
        }
        return START_NOT_STICKY;
    }

    private void playIncomingSound() {
        playSound(R.raw.incoming);
    }

    private void playOutgoingSound() {
        playSound(R.raw.outgoing);
    }

    private void playSound(int resId) {
        try {
            AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (audioManager != null) {
                audioManager.setMode(AudioManager.MODE_IN_CALL);
                audioManager.setSpeakerphoneOn(false);
            }

            if (mediaPlayer != null) {
                mediaPlayer.release();
            }
            mediaPlayer = MediaPlayer.create(this, resId);
            mediaPlayer.setLooping(true);
            mediaPlayer.setVolume(1.0f, 1.0f);
            mediaPlayer.start();
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void stopSoundPlayback() {
        try {
            AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (audioManager != null) {
                audioManager.setMode(AudioManager.MODE_NORMAL);
            }

            if (mediaPlayer != null && mediaPlayer.isPlaying()) {
                mediaPlayer.stop();
                mediaPlayer.release();
                mediaPlayer = null;
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    public void onDestroy() {
        stopSoundPlayback();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
