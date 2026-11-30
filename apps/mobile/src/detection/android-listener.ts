/**
 * Android Notification Listener Config (Samsung Galaxy S23 / One UI)
 * Focused strictly on PhonePe, Google Pay, and Bank alerts (no SMS permission).
 */
export interface AndroidDetectionConfig {
  enabled: boolean;
  allowedPackages: string[];
}

export const DEFAULT_ANDROID_DETECTION_CONFIG: AndroidDetectionConfig = {
  enabled: false, // Opt-in only
  allowedPackages: [
    'com.phonepe.app',
    'com.google.android.apps.nbu.paisa.user',
    'com.csam.icici.bank.imobile',
    'com.snapwork.hdfc',
    'com.sbi.lotusintouch',
    'com.axis.mobile',
  ],
};
