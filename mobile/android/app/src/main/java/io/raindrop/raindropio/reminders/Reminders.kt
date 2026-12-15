package io.raindrop.raindropio.reminders

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import io.raindrop.raindropio.R
import org.json.JSONObject

// The phone's alarms for Reminders, one per Bookmark id. What to schedule is decided in JS (modules/reminders/plan.js);
// this only keeps each alarm, fired or not, so a reboot or an app update can set the pending ones again.
object Reminders {
    const val ACTION = "io.raindrop.raindropio.REMINDER"
    private const val CHANNEL = "reminders"

    data class Alarm(val id: Long, val at: Long, val title: String, val text: String, val fired: Boolean)

    private fun store(context: Context) = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)

    fun list(context: Context): List<Alarm> = store(context).all.mapNotNull { (key, value) ->
        val json = JSONObject(value as? String ?: return@mapNotNull null)
        Alarm(key.toLong(), json.getLong("at"), json.getString("title"), json.getString("text"), json.optBoolean("fired"))
    }

    private fun save(context: Context, alarm: Alarm) {
        val json = JSONObject().put("at", alarm.at).put("title", alarm.title).put("text", alarm.text).put("fired", alarm.fired)
        store(context).edit().putString(alarm.id.toString(), json.toString()).apply()
    }

    fun schedule(context: Context, id: Long, at: Long, title: String, text: String) {
        save(context, Alarm(id, at, title, text, false))
        setAlarm(context, id, at)
    }

    // A notification already shown stays: the server clears a Reminder right after it is due
    fun cancel(context: Context, id: Long) {
        context.getSystemService(AlarmManager::class.java).cancel(pendingAlarm(context, id))
        store(context).edit().remove(id.toString()).apply()
    }

    // Signed out: no alarm and no notification is left
    fun cancelAll(context: Context) {
        list(context).forEach { cancel(context, it.id) }
        NotificationManagerCompat.from(context).cancelAll()
    }

    // After a reboot or an app update. One whose time passed while the phone was off notifies at once.
    fun rescheduleAll(context: Context) {
        list(context).filter { !it.fired }.forEach { setAlarm(context, it.id, it.at) }
    }

    fun canNotify(context: Context) = NotificationManagerCompat.from(context).areNotificationsEnabled()

    fun canAlarmExactly(context: Context) =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S || context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    // An alarm in the past fires at once. Without exact alarms Android may run it a few minutes late.
    private fun setAlarm(context: Context, id: Long, at: Long) {
        val alarms = context.getSystemService(AlarmManager::class.java)
        val pending = pendingAlarm(context, id)
        if (canAlarmExactly(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    }

    // The Bookmark's link, hoardly://bookmark/<id>, tells each alarm apart and opens the Bookmark in the app
    private fun link(id: Long) = Uri.parse("hoardly://bookmark/$id")

    private fun pendingAlarm(context: Context, id: Long): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).setAction(ACTION).setData(link(id))
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    // The alarm fired: shows the Bookmark's title and the start of its Note, on the Reminders channel
    @SuppressLint("MissingPermission") // canNotify checks it
    fun notify(context: Context, link: Uri) {
        val id = link.lastPathSegment?.toLongOrNull() ?: return
        val alarm = list(context).find { it.id == id } ?: return
        save(context, alarm.copy(fired = true))
        if (!canNotify(context)) return

        val manager = context.getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_DEFAULT))
        val open = Intent(Intent.ACTION_VIEW, link).setPackage(context.packageName)
        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(alarm.title)
            .setContentText(alarm.text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(alarm.text))
            .setContentIntent(PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
            .build()
        NotificationManagerCompat.from(context).notify(id.toString(), 0, notification)
    }
}
