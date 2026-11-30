package com.webrajya.mymoney.notifications

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.Intent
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
 * Android NotificationListenerService for My Money.
 *
 * Privacy & Policy Guarantees:
 * - Only processes notifications from user-approved UPI / Bank packages.
 * - Immediately drops messages containing OTPs, UPI PINs, MPINs, CVVs, or passwords.
 * - Requires explicit user opt-in via Android Notification Access Settings.
 */
class MyMoneyNotificationService : NotificationListenerService() {

  companion object {
    @Volatile
    var reactContext: ReactApplicationContext? = null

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

    // Privacy Guard: never forward OTPs, PINs, or passwords to JS or storage
    if (SENSITIVE_AUTH_REGEX.containsMatchIn("$title $text")) return

    val ctx = reactContext ?: return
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
