package com.hikkistudio.fit.experimental;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;

/** One alarm slot for the current exercise or rest, independent of recurring reminders. */
public final class TrainingAlarm extends BroadcastReceiver {
    private static final int ID = 94100;
    private static final long MAX_DELAY_MS = 8_000;
    private static boolean foreground;

    private static SharedPreferences state(Context context) {
        return context.getSharedPreferences("hikki_training_alarm", Context.MODE_PRIVATE);
    }

    private static PendingIntent pending(Context context, long due, int flags) {
        Intent intent = new Intent(context, TrainingAlarm.class).putExtra("due", due);
        return PendingIntent.getBroadcast(context, ID, intent, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void clearNotification(Context context) {
        context.getSystemService(NotificationManager.class).cancel(ID);
    }

    private static void cancelPending(Context context) {
        PendingIntent previous = pending(context, 0L, PendingIntent.FLAG_NO_CREATE);
        if (previous != null) {
            context.getSystemService(AlarmManager.class).cancel(previous);
            previous.cancel();
        }
    }

    static synchronized void update(Context context, long due, boolean rest, boolean sound, boolean vibration) {
        cancelPending(context);
        clearNotification(context);
        state(context).edit().putLong("due", due).putBoolean("rest", rest)
                .putBoolean("sound", sound).putBoolean("vibration", vibration).commit();
        if (!foreground) arm(context);
    }

    static synchronized void foregroundChanged(Context context, boolean visible) {
        foreground = visible;
        if (visible) {
            cancelPending(context);
            clearNotification(context);
        } else {
            arm(context);
        }
    }

    static synchronized boolean wasDelivered(Context context, long deadline) {
        return state(context).getLong("delivered", -1) == deadline;
    }

    private static void arm(Context context) {
        long due = state(context).getLong("due", 0);
        long now = System.currentTimeMillis();
        if (due < now - MAX_DELAY_MS || wasDelivered(context, due)) return;
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent action = pending(context, due, PendingIntent.FLAG_UPDATE_CURRENT);
        long trigger = Math.max(due, now);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, action);
                return;
            } catch (SecurityException ignored) {
                // Exact alarm access can be revoked between the check and scheduling.
            }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, action);
    }

    @Override public void onReceive(Context context, Intent intent) {
        synchronized (TrainingAlarm.class) {
            SharedPreferences preferences = state(context);
            long due = intent.getLongExtra("due", -1);
            long late = System.currentTimeMillis() - due;
            if (foreground || due != preferences.getLong("due", 0) || late < 0 || late > MAX_DELAY_MS
                    || wasDelivered(context, due)) return;
            if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) return;

            boolean sound = preferences.getBoolean("sound", true);
            boolean vibration = preferences.getBoolean("vibration", true);
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            String channelId = "hikki_training_rc2_" + (sound ? "s" : "q") + (vibration ? "v" : "n");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(channelId, "Temporizadores",
                        sound || vibration ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_LOW);
                channel.enableVibration(vibration);
                channel.setSound(sound ? RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION) : null,
                        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
                channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
                manager.createNotificationChannel(channel);
            }

            Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            PendingIntent open = PendingIntent.getActivity(context, ID, launch, PendingIntent.FLAG_IMMUTABLE);
            String text = preferences.getBoolean("rest", true) ? "Descanso concluído" : "Série cronometrada concluída";
            NotificationCompat.Builder notification = new NotificationCompat.Builder(context, channelId)
                    .setSmallIcon(R.drawable.ic_notification_timer)
                    .setContentTitle("Hikki Fit")
                    .setContentText(text)
                    .setContentIntent(open)
                    .setAutoCancel(true)
                    .setOnlyAlertOnce(true)
                    .setTimeoutAfter(MAX_DELAY_MS);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                notification.setDefaults((sound ? Notification.DEFAULT_SOUND : 0) | (vibration ? Notification.DEFAULT_VIBRATE : 0));
            }
            manager.notify(ID, notification.build());
            preferences.edit().putLong("delivered", due).commit();
        }
    }
}
