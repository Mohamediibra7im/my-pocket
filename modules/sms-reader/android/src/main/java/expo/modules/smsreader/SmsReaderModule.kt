package expo.modules.smsreader

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Reads SMS messages from the phone's inbox, and bank apps' notifications. Used to turn bank and wallet messages into spending to review. */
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

    /** Whether you gave this app notification access in Android's settings. */
    Function("readsApps") {
      NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    }

    /** Opens the page where you give or take it: this app's own, or the list of apps on older phones. */
    Function("openAppAccess") {
      val list = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val listener = ComponentName(context, AppNotificationListener::class.java)
        val page = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
          .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, listener.flattenToString())
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
          context.startActivity(page)
        } catch (e: ActivityNotFoundException) {
          context.startActivity(list)
        }
      } else {
        context.startActivity(list)
      }
    }

    /** Apps that can be opened, by name: enough to find your banks' (see <queries> in the manifest). */
    AsyncFunction("launcherApps") {
      val packages = context.packageManager
      packages.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
        .map { it.activityInfo.applicationInfo }
        .distinctBy { it.packageName }
        .filter { it.packageName != context.packageName }
        .map { mapOf("id" to it.packageName, "label" to packages.getApplicationLabel(it).toString()) }
    }

    Function("setApps") { ids: List<String> -> AppNotifications.choose(context, ids) }

    AsyncFunction("waitingFromApps") { AppNotifications.waiting(context) }

    Function("dropFromApps") { count: Int -> AppNotifications.drop(context, count) }
  }
}
