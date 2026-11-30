'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Download, FileSpreadsheet, FileText, Send, ShieldCheck } from 'lucide-react';
import {
  answerFinancialQuery,
  exportReportToCsv,
  exportReportToExcelXml,
  exportReportToPdfTextBytes,
  generateReport,
  type AiAssistantResponse,
  type ReportType,
} from '@mymoney/business-logic';
import { loadDashboardData, type DashboardDataPayload } from '@/lib/supabase/dashboard';
import { Badge, Button, Card, Input, Select } from '../ui/primitives';

const REPORT_OPTIONS: { id: ReportType; label: string }[] = [
  { id: 'daily', label: '1. Daily Report' },
  { id: 'weekly', label: '2. Weekly Report' },
  { id: 'monthly', label: '3. Monthly Report' },
  { id: 'yearly', label: '4. Yearly Report' },
  { id: 'category', label: '5. Category Report' },
  { id: 'account_statement', label: '6. Account Statement' },
  { id: 'cash_ledger', label: '7. Cash Ledger' },
  { id: 'income', label: '8. Income Report' },
  { id: 'expense', label: '9. Expense Report' },
  { id: 'savings', label: '10. Savings Report' },
];

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdvancedReportsModule() {
  const [payload, setPayload] = useState<DashboardDataPayload | null>(null);
  const [reportType, setReportType] = useState<ReportType>('monthly');
  const [accountId, setAccountId] = useState('acc-hdfc');

  useEffect(() => {
    void loadDashboardData().then(setPayload);
  }, []);

  const report = useMemo(() => {
    if (!payload) return null;
    return generateReport(reportType, {
      accounts: payload.accounts,
      transactions: payload.transactions,
      accountId,
    });
  }, [payload, reportType, accountId]);

  if (!payload || !report) {
    return <Card className="h-48 bg-[var(--mm-surface)]"><div /></Card>;
  }

  return (
    <div className="space-y-6">
      <Card padding="p-4" className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 flex-1 max-w-xl">
          <Select label="Report Type" value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)}>
            {REPORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </Select>
          {reportType === 'account_statement' && (
            <Select label="Account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {payload.accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </Select>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              triggerDownload(
                new Blob([exportReportToCsv(report)], { type: 'text/csv;charset=utf-8;' }),
                `mymoney-${report.type}.csv`,
              )
            }
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              triggerDownload(
                new Blob([exportReportToExcelXml(report)], { type: 'application/vnd.ms-excel' }),
                `mymoney-${report.type}.xls`,
              )
            }
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              const bytes = exportReportToPdfTextBytes(report);
              const ab = new ArrayBuffer(bytes.byteLength);
              new Uint8Array(ab).set(bytes);
              triggerDownload(new Blob([ab], { type: 'application/pdf' }), `mymoney-${report.type}.pdf`);
            }}
          >
            <FileText className="h-3.5 w-3.5" /> PDF
          </Button>
        </div>
      </Card>

      <Card padding="p-0" className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--mm-border)] px-5 py-3.5">
          <div>
            <h2 className="font-bold text-base">{report.title}</h2>
            <p className="text-xs text-[var(--mm-text-secondary)]">{report.periodLabel}</p>
          </div>
          <Badge tone="blue">{report.rows.length} rows</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--mm-surface-subtle)] text-xs uppercase text-[var(--mm-text-secondary)]">
              <tr>
                {report.columns.map((c) => (
                  <th key={c.key} className="px-4 py-2.5 font-semibold">{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--mm-border)]">
              {report.rows.map((row, idx) => (
                <tr key={idx}>
                  {report.columns.map((c) => (
                    <td key={c.key} className="px-4 py-2.5 tabular-nums">{String(row[c.key] ?? '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

const SAMPLE_QUESTIONS = [
  'How much did I spend this month?',
  'How much did I spend on petrol?',
  'What is my current cash balance?',
  'Which category has the highest expenses?',
  'Compare my last three months.',
  'How much did I save this year?',
  'What are my upcoming recurring payments?',
];

export function AiAssistantModule() {
  const [payload, setPayload] = useState<DashboardDataPayload | null>(null);
  const [question, setQuestion] = useState(SAMPLE_QUESTIONS[0]!);
  const [history, setHistory] = useState<{ q: string; res: AiAssistantResponse }[]>([]);

  useEffect(() => {
    void loadDashboardData().then(setPayload);
  }, []);

  const ask = (qText: string) => {
    if (!payload || !qText.trim()) return;
    const res = answerFinancialQuery(qText, {
      authenticatedUserId: 'authenticated-user',
      accounts: payload.accounts,
      transactions: payload.transactions,
      upcomingBills: payload.upcomingBills,
      now: new Date('2026-11-27T12:00:00+05:30'),
    });
    setHistory((prev) => [{ q: qText, res }, ...prev]);
  };

  return (
    <div className="space-y-6">
      <Card className="border-[#2855E8]/30 bg-[#2855E8]/5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-[#16A36A] shrink-0 mt-0.5" />
          <div className="text-xs text-[var(--mm-text-secondary)]">
            <strong className="text-[var(--mm-text-primary)] block mb-0.5">Grounded &amp; Read-Only Financial Assistant</strong>
            Answers are computed deterministically from your authenticated database records. No credentials or service-role keys are exposed, and transactions are never executed without explicit confirmation.
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => {
                setQuestion(sq);
                ask(sq);
              }}
              className="rounded-xl bg-[var(--mm-surface-subtle)] px-3 py-1.5 text-xs font-medium hover:bg-[#2855E8]/15 hover:text-[#2855E8] transition-colors"
            >
              {sq}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="flex gap-2"
        >
          <div className="flex-1">
            <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about your spending, cash, budgets, or savings..." />
          </div>
          <Button type="submit" variant="primary">
            <Send className="h-4 w-4" /> Ask
          </Button>
        </form>
      </Card>

      <div className="space-y-3">
        {history.map((item, idx) => (
          <Card key={idx} className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#2855E8] flex items-center gap-1.5">
                <Bot className="h-4 w-4" /> {item.q}
              </span>
              <Badge tone="neutral">{item.res.analysedPeriod}</Badge>
            </div>
            <p className="text-sm font-medium">{item.res.answer}</p>
            {item.res.dataCompletenessNote && (
              <p className="text-xs text-[var(--mm-text-secondary)]">{item.res.dataCompletenessNote}</p>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
