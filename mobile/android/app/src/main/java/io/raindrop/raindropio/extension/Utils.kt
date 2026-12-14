package io.raindrop.raindropio.extension

import android.content.ContentResolver
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.provider.OpenableColumns
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap

object Utils {
    @JvmStatic
    fun getFileFromUri(uri: Uri, context: Context): WritableMap {
        val cr: ContentResolver = context.contentResolver
        val returnCursor: Cursor? = cr.query(uri, null, null, null, null)
        val nameIndex = returnCursor?.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        returnCursor?.moveToFirst()

        val file = Arguments.createMap()
        file.putString("uri", uri.toString())
        file.putString("type", cr.getType(uri))
        file.putString("name", nameIndex?.takeIf { it >= 0 }?.let { returnCursor.getString(it) })

        returnCursor?.close()

        return file
    }
}
