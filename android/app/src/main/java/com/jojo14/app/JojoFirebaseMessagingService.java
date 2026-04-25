package com.jojo14.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class JojoFirebaseMessagingService extends FirebaseMessagingService {
    private static final String CALLS_CHANNEL = "calls";
    private static final String MESSAGES_CHANNEL = "messages";
    private static final int CALL_NOTIFICATION_ID = 1001;
    private static final int MESSAGE_NOTIFICATION_ID = 2001;

    @Override
    public void onMessageReceived(RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);

        // معالجة البيانات
        if (remoteMessage.getData().size() > 0) {
            String type = remoteMessage.getData().get("type");
            if ("call".equals(type)) {
                handleCallNotification(remoteMessage);
            } else if ("message".equals(type)) {
                handleMessageNotification(remoteMessage);
            }
        }

        // معالجة الإشعار العام
        if (remoteMessage.getNotification() != null) {
            String title = remoteMessage.getNotification().getTitle();
            String body = remoteMessage.getNotification().getBody();
            showSimpleNotification(title, body);
        }
    }

    @Override
    public void onNewToken(String token) {
        super.onNewToken(token);
        // إرسال التوكن إلى React عبر JavaScript Bridge
        MainActivity.instance.onFCMTokenReceived(token);
    }

    private void handleCallNotification(RemoteMessage remoteMessage) {
        String callerId = remoteMessage.getData().get("callerId");
        String callerName = remoteMessage.getData().get("callerName");
        String callType = remoteMessage.getData().get("callType");
        String roomId = remoteMessage.getData().get("roomId");
        String avatarUrl = remoteMessage.getData().get("avatarUrl");

        // تشغيل الصوت
        Intent soundIntent = new Intent(this, CallService.class);
        soundIntent.setAction("PLAY_INCOMING_SOUND");
        startService(soundIntent);

        // إرسال إشعار للمستخدم
        showCallNotification(callerName, callType, roomId);

        // إشعار JavaScript Bridge
        MainActivity.instance.onIncomingCall(callerId, callerName, callType, roomId, avatarUrl);
    }

    private void handleMessageNotification(RemoteMessage remoteMessage) {
        String senderName = remoteMessage.getData().get("senderName");
        String message = remoteMessage.getData().get("message");
        String chatId = remoteMessage.getData().get("chatId");

        showMessageNotification(senderName, message, chatId);
    }

    private void showCallNotification(String callerName, String callType, String roomId) {
        createNotificationChannelIfNeeded();

        Intent intent = new Intent(this, MainActivity.class);
        intent.putExtra("callerId", roomId);
        intent.putExtra("callType", callType);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CALLS_CHANNEL)
            .setContentTitle("مكالمة من " + callerName)
            .setContentText("مكالمة " + ("video".equals(callType) ? "فيديو" : "صوتية"))
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setFullScreenIntent(pendingIntent, true);

        NotificationManager notificationManager = getSystemService(NotificationManager.class);
        if (notificationManager != null) {
            notificationManager.notify(CALL_NOTIFICATION_ID, builder.build());
        }
    }

    private void showMessageNotification(String senderName, String message, String chatId) {
        createNotificationChannelIfNeeded();

        Intent intent = new Intent(this, MainActivity.class);
        intent.putExtra("chatId", chatId);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, MESSAGES_CHANNEL)
            .setContentTitle(senderName)
            .setContentText(message)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT);

        NotificationManager notificationManager = getSystemService(NotificationManager.class);
        if (notificationManager != null) {
            notificationManager.notify(MESSAGE_NOTIFICATION_ID, builder.build());
        }
    }

    private void showSimpleNotification(String title, String body) {
        createNotificationChannelIfNeeded();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, MESSAGES_CHANNEL)
            .setContentTitle(title)
            .setContentText(body)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT);

        NotificationManager notificationManager = getSystemService(NotificationManager.class);
        if (notificationManager != null) {
            notificationManager.notify((int) System.currentTimeMillis(), builder.build());
        }
    }

    private void createNotificationChannelIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel callsChannel = new NotificationChannel(CALLS_CHANNEL,
                "مكالمات", NotificationManager.IMPORTANCE_MAX);
            callsChannel.setShowBadge(true);

            NotificationChannel messagesChannel = new NotificationChannel(MESSAGES_CHANNEL,
                "الرسائل", NotificationManager.IMPORTANCE_DEFAULT);
            messagesChannel.setShowBadge(true);

            NotificationManager notificationManager = getSystemService(NotificationManager.class);
            if (notificationManager != null) {
                notificationManager.createNotificationChannel(callsChannel);
                notificationManager.createNotificationChannel(messagesChannel);
            }
        }
    }
}
