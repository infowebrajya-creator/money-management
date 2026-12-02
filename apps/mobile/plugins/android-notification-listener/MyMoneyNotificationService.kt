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

/**
 * Android NotificationListenerService for My Money (Samsung Galaxy S23).
 *
 * Flow:
 * 1. Listens only to Google Pay, PhonePe, and Indian Bank alerts.
 * 2. Drops OTPs, UPI PINs, MPINs, CVVs, and passwords immediately in memory.
 * 3. Emits event to React Native AND posts a tap-to-tag notification prompt
 *    ("Where did you spend this? Reason optional") with deep link mymoney://tag.
 */
class MyMoneyNotificationService : NotificationListenerService() {

  companion object {
    @Volatile
    var reactContext: ReactApplicationContext? = null

    private const val CHANNEL_ID = "mymoney_payment_prompts"
    private val ALLOWED_PACKAGES = setOf(
      "com.phonepe.app",
      "com.google.android.apps.nbu.paisa.user",
      "com.csam.icici.bank.imobile",
      "com.snapwork.hdfc",
      "com.sbi.lotusintouch",
      "com.axis.mobile"
    )

    private val SENSITIVE_AUTH_REGEX = Regex(
      "\\b(otp|one\\s*time\\s*password|upi\\s*pin|mpin|cvv|password|verification\\s*code)\\b",
      RegexOption.IGNORE_CASE
    )

    private val PAYMENT_HINT_REGEX = Regex(
      "(?:₹|rs\\.?|inr)\\s*[\\d,]+",
      RegexOption.IGNORE_CASE
    )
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
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim()
      ?: extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim()
      ?: ""

    if (text.isEmpty()) return

    // Privacy Guard: never forward or prompt on OTPs, PINs, or passwords
    val combined = "$title $text"
    if (SENSITIVE_AUTH_REGEX.containsMatchIn(combined)) return
    if (!PAYMENT_HINT_REGEX.containsMatchIn(combined)) return

    // 1. Emit to JS if app is active
    reactContext?.let { ctx ->
      val payload = Arguments.createMap().apply {
        putString("packageName", pkg)
        putString("title", title)
        putString("body", text)
        putDouble("receivedAtMs", sbn.postTime.toDouble())
      }
      ctx
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("MyMoneyPaymentNotification", payload)
    }

    // 2. Post "Ask me after payment" prompt notification with deep link to Quick Tag Sheet
    showQuickTagPromptNotification(pkg, title, text, sbn.postTime)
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
      .setContentTitle("Tag payment: $title")
      .setContentText("$body · Tap to select category & reason (optional)")
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)
      .build()

    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.notify((receivedAtMs % Int.MAX_VALUE).toInt(), notification)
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
}
