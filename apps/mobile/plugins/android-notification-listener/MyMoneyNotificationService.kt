package com.webrajya.mymoney.notifications

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONArray
import org.json.JSONObject

/**
 * Android NotificationListenerService for My Money (Samsung Galaxy S23).
 *
 * Flow:
 * 1. Listens only to Google Pay, PhonePe, Paytm, BHIM, and Indian Bank alerts/SMS.
 * 2. Drops OTPs, UPI PINs, MPINs, CVVs, and passwords immediately in memory.
 * 3. Persists each valid payment into SharedPreferences so background payments
 *    are never lost when My Money is closed, emits to JS if active, and posts
 *    a tap-to-tag notification prompt with deep link mymoney://tag.
 */
class MyMoneyNotificationService : NotificationListenerService() {

  companion object {
    @Volatile
    var reactContext: ReactApplicationContext? = null

    private const val CHANNEL_ID = "mymoney_payment_prompts"
    private const val PREFS_NAME = "mymoney_notification_queue"
    private const val KEY_PENDING_EVENTS = "pending_events"
    private const val KEY_LAST_CAPTURED = "last_captured_info"

    private val ALLOWED_PACKAGES = setOf(
      "com.phonepe.app",
      "com.phonepe.app.business",
      "com.google.android.apps.nbu.paisa.user",
      "net.one97.paytm",
      "in.org.npci.upiapp",
      "com.csam.icici.bank.imobile",
      "com.snapwork.hdfc",
      "com.sbi.lotusintouch",
      "com.axis.mobile",
      "com.google.android.apps.messaging",
      "com.samsung.android.messaging"
    )

    private val SENSITIVE_AUTH_REGEX = Regex(
      "\\b(otp|one\\s*time\\s*password|upi\\s*pin|mpin|cvv|password|verification\\s*code)\\b",
      RegexOption.IGNORE_CASE
    )

    private val PAYMENT_HINT_REGEX = Regex(
      "(?:₹|rs\\.?|inr)\\s*[\\d,]+",
      RegexOption.IGNORE_CASE
    )

    fun enqueueEvent(context: Context, pkg: String, title: String, body: String, receivedAtMs: Long) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val existingRaw = prefs.getString(KEY_PENDING_EVENTS, "[]") ?: "[]"
      val arr = try { JSONArray(existingRaw) } catch (_: Exception) { JSONArray() }

      val item = JSONObject().apply {
        put("packageName", pkg)
        put("title", title)
        put("body", body)
        put("receivedAtMs", receivedAtMs)
      }
      arr.put(item)

      // Keep last 50 queued events max
      val trimmed = JSONArray()
      val start = if (arr.length() > 50) arr.length() - 50 else 0
      for (i in start until arr.length()) {
        trimmed.put(arr.get(i))
      }

      prefs.edit()
        .putString(KEY_PENDING_EVENTS, trimmed.toString())
        .putString(KEY_LAST_CAPTURED, "$pkg · ${java.text.DateFormat.getTimeInstance().format(java.util.Date(receivedAtMs))}")
        .apply()
    }

    fun drainQueue(context: Context): JSONArray {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_PENDING_EVENTS, "[]") ?: "[]"
      prefs.edit().putString(KEY_PENDING_EVENTS, "[]").apply()
      return try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
    }

    fun getLastCaptured(context: Context): String? {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      return prefs.getString(KEY_LAST_CAPTURED, null)
    }
  }

  override fun onCreate() {
    super.onCreate()
    ensurePromptChannel()
  }

  private fun ensurePromptChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Payment Tagging Prompts",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Asks where and why you spent after Google Pay or PhonePe payments"
      }
      manager.createNotificationChannel(channel)
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val pkg = sbn.packageName ?: return
    if (!ALLOWED_PACKAGES.contains(pkg)) return

    val extras = sbn.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
    val primaryText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
    val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim() ?: ""

    val bodyParts = listOf(primaryText, bigText, subText).filter { it.isNotEmpty() }.distinct()
    val body = bodyParts.joinToString(" ").trim()
    val combined = listOf(title, body).filter { it.isNotEmpty() }.joinToString(" ").trim()

    if (combined.isEmpty()) return

    // Privacy Guard: never persist, forward, or prompt on OTPs, PINs, or passwords
    if (SENSITIVE_AUTH_REGEX.containsMatchIn(combined)) return
    if (!PAYMENT_HINT_REGEX.containsMatchIn(combined)) return

    val safeBody = if (body.isNotEmpty()) body else title

    // 1. Always persist in SharedPreferences queue so background payments are never lost
    enqueueEvent(applicationContext, pkg, title, safeBody, sbn.postTime)

    // 2. Emit to JS immediately if app is active
    reactContext?.let { ctx ->
      val payload = Arguments.createMap().apply {
        putString("packageName", pkg)
        putString("title", title)
        putString("body", safeBody)
        putDouble("receivedAtMs", sbn.postTime.toDouble())
      }
      ctx
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("MyMoneyPaymentNotification", payload)
    }

    // 3. Post "Ask me after payment" prompt notification with deep link to Quick Tag Sheet
    showQuickTagPromptNotification(pkg, title, safeBody, sbn.postTime)
  }

  private fun showQuickTagPromptNotification(
    pkg: String,
    title: String,
    body: String,
    receivedAtMs: Long
  ) {
    ensurePromptChannel()
    val deepLink = Uri.Builder()
      .scheme("mymoney")
      .authority("tag")
      .appendQueryParameter("pkg", pkg)
      .appendQueryParameter("title", title)
      .appendQueryParameter("body", body)
      .appendQueryParameter("ts", receivedAtMs.toString())
      .build()

    val tapIntent = Intent(Intent.ACTION_VIEW, deepLink).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pendingIntent = PendingIntent.getActivity(
      this,
      (receivedAtMs % Int.MAX_VALUE).toInt(),
      tapIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }

    val notification = builder
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle("Tag payment: ${if (title.isNotEmpty()) title else "UPI Payment"}")
      .setContentText("$body · Tap to select category & reason")
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)
      .build()

    try {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      manager.notify((receivedAtMs % Int.MAX_VALUE).toInt(), notification)
    } catch (_: SecurityException) {
      // POST_NOTIFICATIONS not yet granted on Android 13+; event is safely queued in SharedPreferences
    }
  }
}

class MyMoneyNotificationModule(private val reactCtx: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactCtx) {

  init {
    MyMoneyNotificationService.reactContext = reactCtx
  }

  override fun getName(): String = "MyMoneyNotificationModule"

  @ReactMethod
  fun isPermissionGranted(promise: Promise) {
    val flat = Settings.Secure.getString(
      reactCtx.contentResolver,
      "enabled_notification_listeners"
    ) ?: ""
    val cn = ComponentName(reactCtx, MyMoneyNotificationService::class.java)
    promise.resolve(flat.contains(cn.flattenToString()))
  }

  @ReactMethod
  fun openNotificationSettings() {
    val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    reactCtx.startActivity(intent)
  }

  @ReactMethod
  fun consumeQueuedNotifications(promise: Promise) {
    val arr = MyMoneyNotificationService.drainQueue(reactCtx)
    val result = Arguments.createArray()
    for (i in 0 until arr.length()) {
      val obj = arr.optJSONObject(i) ?: continue
      val map = Arguments.createMap().apply {
        putString("packageName", obj.optString("packageName", ""))
        putString("title", obj.optString("title", ""))
        putString("body", obj.optString("body", ""))
        putDouble("receivedAtMs", obj.optDouble("receivedAtMs", System.currentTimeMillis().toDouble()))
      }
      result.pushMap(map)
    }
    promise.resolve(result)
  }

  @ReactMethod
  fun getLastCapturedInfo(promise: Promise) {
    promise.resolve(MyMoneyNotificationService.getLastCaptured(reactCtx))
  }
}
