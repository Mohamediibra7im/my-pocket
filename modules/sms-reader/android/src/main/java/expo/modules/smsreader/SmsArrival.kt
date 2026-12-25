package expo.modules.smsreader

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.util.Log
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

// Each step is logged (never the message), so `adb logcat -s SmsReader` shows how far a new message got.
private const val TAG = "SmsReader"

/**
 * Android calls this when an SMS arrives, even with the app closed. The message is taken from the
 * broadcast itself: the phone's SMS app saves it to the inbox a moment later, and waiting for that
 * is not possible on phones that freeze the app again seconds after waking it (Samsung: about 6).
 */
class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    val task = Intent(context, SmsTaskService::class.java)
    try {
      // A long message arrives in parts.
      val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent)
      if (parts != null && parts.isNotEmpty()) {
        task.putExtra("from", parts[0].displayOriginatingAddress)
        task.putExtra("body", parts.joinToString("") { it.displayMessageBody ?: "" })
        task.putExtra("date", System.currentTimeMillis())
      }
    } catch (e: RuntimeException) {
      // A message Android couldn't decode: the task reads the inbox instead.
      Log.w(TAG, "Could not take the new message from the broadcast", e)
    }
    try {
      // Allowed from the background: receiving an SMS puts the app on Android's temporary allowlist.
      context.startService(task)
      HeadlessJsTaskService.acquireWakeLockNow(context)
      Log.i(TAG, "New message: starting the task")
    } catch (e: IllegalStateException) {
      // Not allowed right now: the message is read the next time the app opens.
      Log.w(TAG, "Could not start reading the new message", e)
    }
  }
}

/**
 * Runs the "SmsArrived" task registered in index.ts, with no screen, and hands it the message. For a
 * bank app's notification it only says so: those wait in AppNotifications.
 */
class SmsTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig {
    val message = Arguments.createMap()
    // Without one (the broadcast couldn't be read), the task reads the inbox.
    val body = intent?.getStringExtra("body")
    if (intent != null && body != null) {
      message.putString("from", intent.getStringExtra("from"))
      message.putString("body", body)
      message.putDouble("date", intent.getLongExtra("date", System.currentTimeMillis()).toDouble())
    }
    if (intent?.getBooleanExtra("app", false) == true) message.putBoolean("app", true)
    return HeadlessJsTaskConfig("SmsArrived", message, 60_000, true)
  }

  override fun onHeadlessJsTaskStart(taskId: Int) {
    Log.i(TAG, "Task $taskId started")
  }

  override fun onHeadlessJsTaskFinish(taskId: Int) {
    Log.i(TAG, "Task $taskId finished")
    super.onHeadlessJsTaskFinish(taskId)
  }
}
