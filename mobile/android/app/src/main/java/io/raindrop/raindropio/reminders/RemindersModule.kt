package io.raindrop.raindropio.reminders

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

// NativeModules.Reminders for modules/reminders: thin, the decisions are in JS. Ids and times come as JS numbers.
class RemindersModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "Reminders"

    @ReactMethod
    fun schedule(id: Double, at: Double, title: String?, text: String?, promise: Promise) {
        Reminders.schedule(reactApplicationContext, id.toLong(), at.toLong(), title.orEmpty(), text.orEmpty())
        promise.resolve(null)
    }

    @ReactMethod
    fun cancel(id: Double, promise: Promise) {
        Reminders.cancel(reactApplicationContext, id.toLong())
        promise.resolve(null)
    }

    @ReactMethod
    fun cancelAll(promise: Promise) {
        Reminders.cancelAll(reactApplicationContext)
        promise.resolve(null)
    }

    // [{ id, at, title, text }], fired or not
    @ReactMethod
    fun list(promise: Promise) {
        val list = Arguments.createArray()
        Reminders.list(reactApplicationContext).forEach {
            list.pushMap(Arguments.createMap().apply {
                putDouble("id", it.id.toDouble())
                putDouble("at", it.at.toDouble())
                putString("title", it.title)
                putString("text", it.text)
            })
        }
        promise.resolve(list)
    }

    @ReactMethod
    fun permissions(promise: Promise) {
        promise.resolve(Arguments.createMap().apply {
            putBoolean("notifications", Reminders.canNotify(reactApplicationContext))
            putBoolean("exactAlarms", Reminders.canAlarmExactly(reactApplicationContext))
        })
    }

    // which: notifications | exactAlarms
    @ReactMethod
    fun openSettings(which: String) {
        val app = reactApplicationContext.packageName
        val intent = if (which == "exactAlarms" && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
            Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:$app"))
        else
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, app)
        reactApplicationContext.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}

class RemindersPackage : ReactPackage {
    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()

    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(RemindersModule(reactContext))
}
