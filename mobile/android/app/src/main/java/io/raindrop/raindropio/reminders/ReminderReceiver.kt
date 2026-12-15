package io.raindrop.raindropio.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

// A Reminder's alarm fired, or the phone restarted or the app was updated (Android drops alarms then)
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Reminders.ACTION -> intent.data?.let { Reminders.notify(context, it) }
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> Reminders.rescheduleAll(context)
        }
    }
}
