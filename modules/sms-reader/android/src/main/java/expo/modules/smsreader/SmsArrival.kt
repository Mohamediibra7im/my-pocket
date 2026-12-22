package expo.modules.smsreader

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** Android calls this when an SMS arrives, even with the app closed. The message is read in JS, from the inbox. */
class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != "android.provider.Telephony.SMS_RECEIVED") return
    try {
      // Allowed from the background: receiving an SMS puts the app on Android's temporary allowlist.
      context.startService(Intent(context, SmsTaskService::class.java))
      HeadlessJsTaskService.acquireWakeLockNow(context)
    } catch (e: IllegalStateException) {
      // Not allowed right now: the message is read the next time the app opens.
      Log.w("SmsReader", "Could not start reading the new message", e)
    }
  }
}

/** Runs the "SmsArrived" task registered in index.ts, with no screen. */
class SmsTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig =
    HeadlessJsTaskConfig("SmsArrived", Arguments.createMap(), 60_000, true)
}
