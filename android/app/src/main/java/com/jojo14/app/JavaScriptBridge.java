package com.jojo14.app;

import android.content.Context;
import android.media.AudioManager;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import com.google.firebase.messaging.FirebaseMessaging;

public class JavaScriptBridge {
    private MainActivity mainActivity;
    private String fcmToken = "";

    public JavaScriptBridge(MainActivity mainActivity) {
        this.mainActivity = mainActivity;
        
        // الحصول على FCM Token
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (task.isSuccessful()) {
                this.fcmToken = task.getResult();
            }
        });
    }

    @JavascriptInterface
    public void playSound(String soundName) {
        mainActivity.playSound(soundName);
    }

    @JavascriptInterface
    public void stopSound(String soundName) {
        mainActivity.stopSound();
    }

    @JavascriptInterface
    public void stopAllSounds() {
        mainActivity.stopAllSounds();
    }

    @JavascriptInterface
    public String getFCMToken() {
        return fcmToken;
    }

    @JavascriptInterface
    public void vibrate(long duration) {
        Vibrator vibrator = (Vibrator) mainActivity.getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            vibrator.vibrate(duration);
        }
    }

    @JavascriptInterface
    public void showToast(String message) {
        mainActivity.runOnUiThread(() -> {
            android.widget.Toast.makeText(mainActivity, message, android.widget.Toast.LENGTH_SHORT).show();
        });
    }

    @JavascriptInterface
    public void routeAudioToEarpiece() {
        AudioManager audioManager = (AudioManager) mainActivity.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager != null) {
            audioManager.setMode(AudioManager.MODE_IN_CALL);
            audioManager.setSpeakerphoneOn(false);
        }
    }

    @JavascriptInterface
    public void routeAudioToSpeaker() {
        AudioManager audioManager = (AudioManager) mainActivity.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager != null) {
            audioManager.setMode(AudioManager.MODE_IN_CALL);
            audioManager.setSpeakerphoneOn(true);
        }
    }

    @JavascriptInterface
    public void toggleAudioRoute() {
        AudioManager audioManager = (AudioManager) mainActivity.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager != null) {
            audioManager.setSpeakerphoneOn(!audioManager.isSpeakerphoneOn());
        }
    }

    @JavascriptInterface
    public boolean isEarpieceMode() {
        AudioManager audioManager = (AudioManager) mainActivity.getSystemService(Context.AUDIO_SERVICE);
        return audioManager != null && !audioManager.isSpeakerphoneOn();
    }

    @JavascriptInterface
    public void startForegroundService() {
        // يمكن إضافة خدمة في المستقبل
    }

    @JavascriptInterface
    public void stopForegroundService() {
        // يمكن إضافة خدمة في المستقبل
    }

    @JavascriptInterface
    public void acquireWakeLock() {
        // صلاحيات الشاشة محفوظة بالفعل في MainActivity
    }

    @JavascriptInterface
    public void releaseWakeLock() {
        // يتم تحرير الـ WakeLock عند إنهاء المكالمة
    }

    @JavascriptInterface
    public void requestPermissions() {
        mainActivity.requestPermissions(new String[]{
            android.Manifest.permission.CAMERA,
            android.Manifest.permission.RECORD_AUDIO,
            android.Manifest.permission.MODIFY_AUDIO_SETTINGS,
            android.Manifest.permission.POST_NOTIFICATIONS
        }, 100);
    }

    @JavascriptInterface
    public void startNativeCall(String roomId, String targetUserId, String callerName, String callerAvatar, String callType) {
        // تم تنفيذ المكالمات عبر WebRTC في جانب الويب
    }

    @JavascriptInterface
    public void endNativeCall() {
        mainActivity.stopAllSounds();
    }

    @JavascriptInterface
    public boolean hasCameraPermission() {
        return mainActivity.checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    @JavascriptInterface
    public boolean hasMicrophonePermission() {
        return mainActivity.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    @JavascriptInterface
    public void exitApp() {
        mainActivity.finish();
        System.exit(0);
    }
}
