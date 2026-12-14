package io.raindrop.raindropio.extension

import android.content.Intent
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableNativeArray
import io.raindrop.raindropio.extension.Utils.getFileFromUri

class ExtensionModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String {
        return "ShareViewController"
    }

    override fun getConstants(): Map<String, Any> {
        return emptyMap()
    }

    @ReactMethod
    fun close() {
        val activity = getCurrentActivity()
        activity?.let {
            val activityClass = it::class.java
            val activityName = activityClass.simpleName
            if (activityName == "ExtensionActivity") {
                it.finish()
            }
        }
    }

    // The share intent as it came: text, subject and files. modules/extension/drafts.js turns it into Bookmarks.
    @ReactMethod
    fun data(promise: Promise) {
        try {
            val activity = getCurrentActivity() ?: throw Exception("no share activity")
            val intent = activity.intent
            val files = WritableNativeArray()

            when (intent?.action) {
                Intent.ACTION_SEND ->
                    intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.let { files.pushMap(getFileFromUri(it, activity)) }
                Intent.ACTION_SEND_MULTIPLE ->
                    intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.forEach { files.pushMap(getFileFromUri(it, activity)) }
            }

            val result = Arguments.createMap()
            // SEND_MULTIPLE usually sends the text as a list, one per file
            val text = intent?.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
                ?: intent?.getCharSequenceArrayListExtra(Intent.EXTRA_TEXT)?.joinToString("\n")
            result.putString("text", text ?: "")
            result.putString("subject", intent?.getStringExtra(Intent.EXTRA_TITLE) ?: intent?.getStringExtra(Intent.EXTRA_SUBJECT) ?: "")
            result.putArray("files", files)
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("error", e)
        }
    }
}