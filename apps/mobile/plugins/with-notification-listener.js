const fs = require('node:fs');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod, withMainApplication } = require('@expo/config-plugins');

const SERVICE_CLASS = 'com.webrajya.mymoney.notifications.MyMoneyNotificationService';

/**
 * Expo Config Plugin for Samsung Galaxy S23 (Android):
 * 1. Registers MyMoneyNotificationService in AndroidManifest.xml
 * 2. Copies Kotlin service & ReactPackage into android/app/src/main/java/...
 * 3. Registers MyMoneyNotificationPackage() in MainApplication.kt
 */
module.exports = function withNotificationListener(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] ?? [];
    const postNotifPerm = 'android.permission.POST_NOTIFICATIONS';
    if (!manifest['uses-permission'].some((p) => p.$?.['android:name'] === postNotifPerm)) {
      manifest['uses-permission'].push({ $: { 'android:name': postNotifPerm } });
    }

    const app = manifest.application?.[0];
    if (!app) return modConfig;

    app.service = app.service ?? [];
    if (!app.service.some((s) => s.$?.['android:name'] === SERVICE_CLASS)) {
      app.service.push({
        $: {
          'android:name': SERVICE_CLASS,
          'android:label': 'My Money Payment Detector',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }],
          },
        ],
      });
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const srcDir = path.join(modConfig.modRequest.projectRoot, 'plugins', 'android-notification-listener');
      const destDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'webrajya',
        'mymoney',
        'notifications',
      );
      fs.mkdirSync(destDir, { recursive: true });
      for (const file of ['MyMoneyNotificationService.kt', 'MyMoneyNotificationPackage.kt']) {
        fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
      }
      return modConfig;
    },
  ]);

  config = withMainApplication(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    const importLine = 'import com.webrajya.mymoney.notifications.MyMoneyNotificationPackage';
    if (!contents.includes(importLine)) {
      contents = contents.replace('import com.facebook.react.ReactApplication', `${importLine}\nimport com.facebook.react.ReactApplication`);
    }
    if (!contents.includes('MyMoneyNotificationPackage()')) {
      if (contents.includes('packages.apply {')) {
        contents = contents.replace('packages.apply {', 'packages.apply {\n              add(MyMoneyNotificationPackage())');
      } else if (contents.includes('return packages')) {
        contents = contents.replace('return packages', 'packages.add(MyMoneyNotificationPackage())\n            return packages');
      }
    }
    modConfig.modResults.contents = contents;
    return modConfig;
  });

  return config;
};
