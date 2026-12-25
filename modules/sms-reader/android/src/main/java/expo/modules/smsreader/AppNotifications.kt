package expo.modules.smsreader

import android.app.Notification
import android.content.Context
import android.content.Intent
import android.os.Process
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import com.facebook.react.HeadlessJsTaskService
import org.json.JSONArray
import org.json.JSONObject

private const val TAG = "SmsReader"
/** Enough for weeks of payments, should the app never get to read them. */
private const val MOST = 200

/**
 * What the chosen bank apps showed, kept in the app's private storage until JavaScript has saved it:
 * unlike an SMS, a notification can't be read again later.
 */
internal object AppNotifications {
  private fun prefs(context: Context) = context.getSharedPreferences("bank-app-notifications", Context.MODE_PRIVATE)
  private fun list(context: Context) = JSONArray(prefs(context).getString("waiting", null) ?: "[]")

  fun choose(context: Context, ids: List<String>) = prefs(context).edit().putStringSet("apps", ids.toSet()).apply()

  fun chosen(context: Context): Set<String> = prefs(context).getStringSet("apps", null) ?: emptySet()

  /** When the last one kept was shown. */
  fun newest(context: Context) = prefs(context).getLong("newest", 0)

  @Synchronized
  fun add(context: Context, from: String, body: String, date: Long) {
    val old = list(context)
    val next = JSONArray()
    for (i in maxOf(0, old.length() - MOST + 1) until old.length()) next.put(old.getJSONObject(i))
    next.put(JSONObject().put("from", from).put("body", body).put("date", date))
    // Written before returning: the phone may freeze or close the app right after.
    prefs(context).edit().putString("waiting", next.toString()).putLong("newest", maxOf(date, newest(context))).commit()
  }

  @Synchronized
  fun waiting(context: Context): List<Map<String, Any?>> {
    val all = list(context)
    return (0 until all.length()).map { i ->
      val one = all.getJSONObject(i)
      mapOf("from" to one.getString("from"), "body" to one.getString("body"), "date" to one.getLong("date").toDouble())
    }
  }

  @Synchronized
  fun drop(context: Context, count: Int) {
    val all = list(context)
    val rest = JSONArray()
    for (i in count until all.length()) rest.put(all.getJSONObject(i))
    prefs(context).edit().putString("waiting", rest.toString()).commit()
  }
}

/**
 * Android passes every app's notifications here once you allow it in its settings. Only those of your
 * own banks' apps are looked at (chosen in JavaScript, see chooseApps); the rest are dropped by their
 * app's id, before their text is read.
 */
class AppNotificationListener : NotificationListenerService() {
  /** Also after a restart or an update: takes what was shown meanwhile and is still there. */
  override fun onListenerConnected() {
    val shown = try {
      activeNotifications
    } catch (e: RuntimeException) {
      Log.w(TAG, "Could not read the notifications already shown", e)
      null
    } ?: return
    val after = AppNotifications.newest(this)
    take(shown.filter { it.postTime > after }.sortedBy { it.postTime })
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn != null) take(listOf(sbn))
  }

  private fun take(shown: List<StatusBarNotification>) {
    val apps = AppNotifications.chosen(this)
    var added = false
    for (sbn in shown) {
      if (sbn.packageName !in apps || sbn.user != Process.myUserHandle()) continue
      val notification = sbn.notification
      if (notification.flags and (Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_ONGOING_EVENT) != 0) continue
      val extras = notification.extras
      val text = extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT)
      val body = listOfNotNull(extras.getCharSequence(Notification.EXTRA_TITLE), text).joinToString("\n")
      // A payment always has an amount.
      if (body.none { it.isDigit() }) continue
      AppNotifications.add(this, appName(sbn.packageName), body, sbn.postTime)
      added = true
    }
    if (added) startTask()
  }

  private fun appName(id: String) = try {
    packageManager.getApplicationLabel(packageManager.getApplicationInfo(id, 0)).toString()
  } catch (e: android.content.pm.PackageManager.NameNotFoundException) {
    id
  }

  private fun startTask() {
    try {
      startService(Intent(this, SmsTaskService::class.java).putExtra("app", true))
      HeadlessJsTaskService.acquireWakeLockNow(this)
      Log.i(TAG, "New bank app notification: starting the task")
    } catch (e: IllegalStateException) {
      // Not allowed right now: it waits, and is read the next time the app opens or hears something.
      Log.w(TAG, "Could not start reading the notification", e)
    }
  }
}
