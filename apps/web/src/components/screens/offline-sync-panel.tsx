'use client';

import React, { useState } from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import type { SyncSummaryCounts } from '@mymoney/transaction-engine';
import { Button, Card } from '../ui/primitives';

export function OfflineSyncStatusPanel() {
  const [online] = useState(true);
  const [counts, setCounts] = useState<SyncSummaryCounts>({
    synced: 8,
    pending: 0,
    failed: 0,
    retrying: 0,
    conflict: 0,
  });

  const handleSync = () => {
    setCounts((c) => ({
      ...c,
      synced: c.synced + c.pending + c.retrying + c.failed,
      pending: 0,
      retrying: 0,
      failed: 0,
    }));
  };

  return (
    <Card padding="p-3.5" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <span className="inline-flex items-center gap-2 font-medium text-[var(--mm-text-primary)]">
          {online ? (
            <Cloud className="h-4 w-4 text-[var(--mm-success)]" strokeWidth={1.5} />
          ) : (
            <CloudOff className="h-4 w-4 text-[#C9A45C]" strokeWidth={1.5} />
          )}
          {online ? 'Online' : 'Offline queue'}
        </span>
        <span className="font-mono text-[var(--mm-text-muted)]">Synced {counts.synced}</span>
        <span className="font-mono text-[var(--mm-text-muted)]">Pending {counts.pending}</span>
        <span className="font-mono text-[var(--mm-text-muted)]">Retrying {counts.retrying}</span>
        <span className="font-mono text-[var(--mm-text-muted)]">Failed {counts.failed}</span>
      </div>

      <Button size="sm" variant="outline" onClick={handleSync}>
        <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} /> Sync
      </Button>
    </Card>
  );
}
