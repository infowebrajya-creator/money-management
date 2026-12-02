'use client';

import React from 'react';
import { Download, ExternalLink, Smartphone } from 'lucide-react';
import { Card } from '../ui/primitives';

const DEFAULT_APK_URL =
  'https://github.com/infowebrajya-creator/money-management/releases/latest/download/my-money.apk';
const RELEASES_URL =
  'https://github.com/infowebrajya-creator/money-management/releases';

export function AndroidApkDownloadCard() {
  const apkUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL || DEFAULT_APK_URL;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--mm-surface-subtle)] text-[#3B6BFF]">
            <Smartphone className="h-4 w-4" strokeWidth={1.5} />
          </div>
          <div>
            <h3 className="text-sm font-medium">Samsung Galaxy S23 App (.apk)</h3>
            <p className="text-xs text-[var(--mm-text-secondary)]">
              Install the native Android app for automatic PhonePe &amp; Google Pay notification detection
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={apkUrl}
            download="my-money.apk"
            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#2855E8] px-3.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#1E44C4]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
            Download APK
          </a>
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--mm-border)] px-3 text-xs font-medium text-[var(--mm-text-secondary)] transition-colors duration-150 hover:text-[var(--mm-text-primary)]"
          >
            Releases <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
          </a>
        </div>
      </div>

      <ol className="space-y-1.5 rounded-xl bg-[var(--mm-surface-subtle)] p-3.5 text-xs text-[var(--mm-text-secondary)]">
        <li>1. Open this website in Chrome on your S23, tap <strong>Download APK</strong>, and tap <strong>Install</strong>.</li>
        <li>2. Open <strong>My Money</strong> and allow <strong>Notification Access</strong> for PhonePe &amp; Google Pay.</li>
        <li>3. Set <strong>Battery → Unrestricted</strong> so background detection stays active.</li>
      </ol>
    </Card>
  );
}
