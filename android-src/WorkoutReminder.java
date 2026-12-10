package com.hikkistudio.fit.experimental;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;

/** Schedules the next real occurrence, then replenishes it without reopening the WebView. */
public final class WorkoutReminder extends BroadcastReceiver {
    private static final int REMINDER = 92000;
    private static final int SNOOZE = 92050;
    private static final String CHANNEL = "hikki_reminders_high_v1";

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("hikki_workout_reminders", Context.MODE_PRIVATE);
    }

    private static JSONObject config(Context context) {
        try {
            return new JSONObject(preferences(context).getString("config", "{}"));
        } catch (JSONException ignored) {
            return new JSONObject();
        }
    }

    private static PendingIntent alarm(Context context, int id, long deadline, int flags) {
        Intent intent = new Intent(context, WorkoutReminder.class).setAction("hikki.WORKOUT_" + id)
                .putExtra("id", id).putExtra("deadline", deadline);
        return PendingIntent.getBroadcast(context, id, intent, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void schedule(Context context, int id, long deadline) {
        AlarmManager manager = context.getSystemService(AlarmManager.class);
        PendingIntent previous = alarm(context, id, 0, PendingIntent.FLAG_NO_CREATE);
        if (previous != null) {
            manager.cancel(previous);
            previous.cancel();
        }
        preferences(context).edit().putLong("alarm_" + id, deadline).commit();
        if (deadline <= 0) return;
        PendingIntent pending = alarm(context, id, deadline, PendingIntent.FLAG_UPDATE_CURRENT);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()) {
            try {
                manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deadline, pending);
                return;
            } catch (SecurityException ignored) {
                // Fall back to the permission-free alarm.
            }
        }
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deadline, pending);
    }

    static synchronized void update(Context context, JSONObject rules) {
        if (!rules.toString().equals(preferences(context).getString("config", ""))) {
            preferences(context).edit().putString("config", rules.toString()).commit();
            schedule(context, SNOOZE, 0);
            context.getSystemService(NotificationManager.class).cancel(REMINDER);
        }
        scheduleNext(context, System.currentTimeMillis());
    }

    private static long atTime(Calendar day, String time) {
        if (!time.matches("([01][0-9]|2[0-3]):[0-5][0-9]")) return 0;
        Calendar date = (Calendar) day.clone();
        date.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time.substring(0, 2)));
        date.set(Calendar.MINUTE, Integer.parseInt(time.substring(3, 5)));
        date.set(Calendar.SECOND, 0);
        date.set(Calendar.MILLISECOND, 0);
        return date.getTimeInMillis();
    }

    private static boolean silent(JSONObject rules, String time) {
        String start = rules.optString("silentStart", "");
        String end = rules.optString("silentEnd", "");
        if (start.isEmpty() || end.isEmpty() || start.equals(end)) return false;
        return start.compareTo(end) < 0 ? time.compareTo(start) >= 0 && time.compareTo(end) < 0
                : time.compareTo(start) >= 0 || time.compareTo(end) < 0;
    }

    private static void scheduleNext(Context context, long after) {
        JSONObject rules = config(context);
        JSONArray weekly = rules.optJSONArray("weekly");
        JSONObject dates = rules.optJSONObject("dates");
        if (weekly == null || dates == null) {
            schedule(context, REMINDER, 0);
            return;
        }
        Calendar day = Calendar.getInstance();
        day.setTimeInMillis(after);
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        format.setLenient(false);
        long next = Long.MAX_VALUE;
        // Each explicit date can skip at most one weekly occurrence.
        for (int offset = 0; offset < 8 + 7 * dates.length(); offset++) {
            String key = format.format(day.getTime());
            String time = dates.has(key) ? dates.optString(key, "") : weekly.optString(day.get(Calendar.DAY_OF_WEEK) - 1, "");
            long at = atTime(day, time);
            if (at > after) {
                next = at;
                break;
            }
            day.add(Calendar.DATE, 1);
        }
        // Explicit dates can also add the only occurrence, arbitrarily far from today.
        for (Iterator<String> keys = dates.keys(); keys.hasNext();) {
            String key = keys.next();
            try {
                Date date = format.parse(key);
                if (date == null) continue;
                day.setTime(date);
                long at = atTime(day, dates.optString(key, ""));
                if (at > after) next = Math.min(next, at);
            } catch (ParseException ignored) {
                // Ignore invalid calendar keys.
            }
        }
        schedule(context, REMINDER, next == Long.MAX_VALUE ? 0 : next);
    }

    @Override public void onReceive(Context context, Intent intent) {
        synchronized (WorkoutReminder.class) {
            String action = intent.getAction();
            if ("hikki.SNOOZE".equals(action)) {
                long now = System.currentTimeMillis();
                JSONObject rules = config(context);
                long when = now + 15 * 60_000L;
                String time = new SimpleDateFormat("HH:mm", Locale.ROOT).format(new Date(when));
                context.getSystemService(NotificationManager.class).cancel(REMINDER);
                if (rules.optBoolean("enabled") && !silent(rules, time)) schedule(context, SNOOZE, when);
                return;
            }
            if (!("hikki.WORKOUT_" + REMINDER).equals(action) && !("hikki.WORKOUT_" + SNOOZE).equals(action)) {
                scheduleNext(context, System.currentTimeMillis());
                long snoozed = preferences(context).getLong("alarm_" + SNOOZE, 0);
                schedule(context, SNOOZE, snoozed > System.currentTimeMillis() ? snoozed : 0);
                return;
            }
            int id = intent.getIntExtra("id", 0);
            long deadline = intent.getLongExtra("deadline", 0);
            long now = System.currentTimeMillis();
            if (deadline <= 0 || deadline != preferences(context).getLong("alarm_" + id, 0)) return;
            if (id == REMINDER) scheduleNext(context, Math.max(now, deadline));
            else schedule(context, SNOOZE, 0);
            if (now - deadline > 30 * 60_000L || !config(context).optBoolean("enabled")) return;
            if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) return;
            notifyWorkout(context);
        }
    }

    private static void notifyWorkout(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.getNotificationChannel(CHANNEL) == null) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Lembretes de treino", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        launch.putExtra("hikki_start_workout", true).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent open = PendingIntent.getActivity(context, REMINDER, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent snooze = new Intent(context, WorkoutReminder.class).setAction("hikki.SNOOZE");
        PendingIntent delay = PendingIntent.getBroadcast(context, SNOOZE, snooze, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        manager.notify(REMINDER, new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification_workout).setContentTitle("Hikki Fit")
                .setContentText("É hora do treino planejado.").setAutoCancel(true).setContentIntent(open)
                .addAction(0, "Iniciar treino", open).addAction(0, "Adiar 15 min", delay).build());
        preferences(context).edit().putLong("lastPosted", System.currentTimeMillis()).apply();
    }

    static long nextAlarm(Context context) {
        return preferences(context).getLong("alarm_" + REMINDER, 0L);
    }

    static long lastPosted(Context context) {
        return preferences(context).getLong("lastPosted", 0L);
    }
}
