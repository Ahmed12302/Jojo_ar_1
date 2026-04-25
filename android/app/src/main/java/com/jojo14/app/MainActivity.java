package com.jojo14.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Bridge;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends BridgeActivity {
    public static MainActivity instance;
    private MediaPlayer mediaPlayer;
    private static final int PERMISSION_REQUEST_CODE = 100;
    private static final String[] REQUIRED_PERMISSIONS = {
        Manifest.permission.CAMERA,
        Manifest.permission.RECORD_AUDIO,
        Manifest.permission.MODIFY_AUDIO_SETTINGS,
        Manifest.permission.READ_EXTERNAL_STORAGE,
        Manifest.permission.WRITE_EXTERNAL_STORAGE,
        Manifest.permission.POST_NOTIFICATIONS,
        Manifest.permission.VIBRATE,
        Manifest.permission.CALL_PHONE,
        Manifest.permission.READ_PHONE_STATE,
        Manifest.permission.WAKE_LOCK,
        Manifest.permission.FOREGROUND_SERVICE,
        Manifest.permission.USE_FULL_SCREEN_INTENT,
        Manifest.permission.DISABLE_KEYGUARD
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        instance = this;

        // ضبط الشاشة
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD |
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);

        // طلب الصلاحيات
        requestRequiredPermissions();

        // إنشاء قنوات الإشعارات
        createNotificationChannels();

        // الحصول على FCM Token
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (task.isSuccessful()) {
                String token = task.getResult();
                onFCMTokenReceived(token);
            }
        });

        // إعداد JavaScript Bridge
        setupJavaScriptBridge();
    }

    private void requestRequiredPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            boolean hasMissingPermissions = false;
            for (String permission : REQUIRED_PERMISSIONS) {
                if (ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED) {
                    hasMissingPermissions = true;
                    break;
                }
            }
            if (hasMissingPermissions) {
                ActivityCompat.requestPermissions(this, REQUIRED_PERMISSIONS, PERMISSION_REQUEST_CODE);
            }
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager notificationManager = getSystemService(NotificationManager.class);
            if (notificationManager != null) {
                NotificationChannel callChannel = new NotificationChannel("calls", "المكالمات",
                    NotificationManager.IMPORTANCE_MAX);
                callChannel.enableVibration(true);
                callChannel.setShowBadge(true);

                NotificationChannel messageChannel = new NotificationChannel("messages", "الرسائل",
                    NotificationManager.IMPORTANCE_DEFAULT);
                messageChannel.enableVibration(true);
                messageChannel.setShowBadge(true);

                notificationManager.createNotificationChannel(callChannel);
                notificationManager.createNotificationChannel(messageChannel);
            }
        }
    }

    public void onFCMTokenReceived(String token) {
        if (getBridge() != null && getBridge().getWebView() != null) {
            evaluateJavaScript("if (window.onFCMTokenReceived) { window.onFCMTokenReceived('" + token + "'); }");
        }
    }

    public void onIncomingCall(String callerId, String callerName, String callType, String roomId, String avatarUrl) {
        if (getBridge() != null && getBridge().getWebView() != null) {
            String escapedName = callerName.replace("'", "\\'");
            String escapedAvatar = (avatarUrl != null ? avatarUrl : "").replace("'", "\\'");
            evaluateJavaScript("if (window.onIncomingCall) { window.onIncomingCall('" + callerId +
                "', '" + escapedName + "', '" + callType + "', '" + roomId + "', '" + escapedAvatar + "'); }");
        }
    }

    private void setupJavaScriptBridge() {
        if (getBridge() != null) {
            getBridge().getWebView().addJavascriptInterface(new JavaScriptBridge(this), "Android");
        }
    }

    public void playSound(String soundName) {
        try {
            AudioManager audioManager = (AudioManager) getSystemService(android.content.Context.AUDIO_SERVICE);
            if (audioManager != null) {
                audioManager.setMode(AudioManager.MODE_IN_CALL);
                audioManager.setSpeakerphoneOn(false);
            }

            int resId = getResources().getIdentifier(soundName, "raw", getPackageName());
            if (resId == 0) return;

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

    public void stopSound() {
        try {
            if (mediaPlayer != null && mediaPlayer.isPlaying()) {
                mediaPlayer.stop();
                mediaPlayer.release();
                mediaPlayer = null;
            }
            AudioManager audioManager = (AudioManager) getSystemService(android.content.Context.AUDIO_SERVICE);
            if (audioManager != null) {
                audioManager.setMode(AudioManager.MODE_NORMAL);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    public void stopAllSounds() {
        stopSound();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == PERMISSION_REQUEST_CODE) {
            evaluateJavaScript("if (window.onPermissionsGranted) { window.onPermissionsGranted(); }");
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (evaluateJavaScript("window.onAndroidBack ? window.onAndroidBack() : false").equals("true")) {
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onResume() {
        super.onResume();
        evaluateJavaScript("if (window.onAppResume) { window.onAppResume(); }");
    }

    @Override
    public void onPause() {
        super.onPause();
        evaluateJavaScript("if (window.onAppPause) { window.onAppPause(); }");
    }

    private String evaluateJavaScript(String script) {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(script, null);
                return "true";
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
        return "false";
    }

    public String getFCMToken() {
        // هذا سيُستدعى من جانب JavaScript
        // ستُرجع القيمة من onFCMTokenReceived
        return "";
    }
}
