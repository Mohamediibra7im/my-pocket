package expo.modules.smsreader

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Reads SMS messages from the phone's inbox. Used to turn bank and wallet messages into spending to review. */
class SmsReaderModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun granted() =
    ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED

  override fun definition() = ModuleDefinition {
    Name("SmsReader")

    Function("hasPermission") { granted() }

    /** Whether Android tells the app about new messages. Installs from before this was asked only have reading. */
    Function("hearsNewMessages") {
      ContextCompat.checkSelfPermission(context, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
    }

    AsyncFunction("requestPermission") { promise: Promise ->
      val permissions = appContext.permissions
      if (permissions == null) {
        promise.resolve(granted())
        return@AsyncFunction
      }
      // One prompt for both: they belong to the same Android permission group.
      permissions.askForPermissions(
        { promise.resolve(granted()) },
        Manifest.permission.READ_SMS,
        Manifest.permission.RECEIVE_SMS,
      )
    }

    /** Inbox messages received after `sinceMs`, oldest first, at most `limit`. */
    AsyncFunction("readSince") { sinceMs: Double, limit: Int ->
      if (!granted()) return@AsyncFunction emptyList<Map<String, Any?>>()
      val messages = mutableListOf<Map<String, Any?>>()
      context.contentResolver.query(
        Uri.parse("content://sms/inbox"),
        arrayOf("address", "body", "date"),
        "date > ?",
        arrayOf(sinceMs.toLong().toString()),
        "date ASC",
      )?.use { cursor ->
        val address = cursor.getColumnIndexOrThrow("address")
        val body = cursor.getColumnIndexOrThrow("body")
        val date = cursor.getColumnIndexOrThrow("date")
        while (cursor.moveToNext() && messages.size < limit) {
          messages.add(
            mapOf(
              "from" to cursor.getString(address),
              "body" to cursor.getString(body),
              "date" to cursor.getLong(date).toDouble(),
            ),
          )
        }
      }
      messages
    }
  }
}
