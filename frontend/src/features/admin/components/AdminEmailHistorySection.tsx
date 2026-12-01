/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  History,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import {
  candidateEmailService,
  type CandidateEmailHistoryRecord,
} from '@/features/admin/services/candidateEmailService';
import {
  buildBrandedDecisionEmailHtml,
  formatBytes,
} from '@/features/admin/utils/candidateEmailTemplates';
import { Badge, Button, Card } from '@/components/ui';

interface AdminEmailHistorySectionProps {
  records: CandidateEmailHistoryRecord[];
  loading: boolean;
  tableMissing?: boolean;
  onRefresh: () => void;
  onRetryFailed: (record: CandidateEmailHistoryRecord) => void;
}

export default function AdminEmailHistorySection({
  records,
  loading,
  tableMissing,
  onRefresh,
  onRetryFailed,
}: AdminEmailHistorySectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'OFFER' | 'REJECTION'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SENT' | 'FAILED'>('ALL');
  const [viewingRecord, setViewingRecord] = useState<CandidateEmailHistoryRecord | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const hasSuccessfulSameType = (rec: CandidateEmailHistoryRecord) => {
    if (!rec.applicationId) return false;
    return records.some(
      (other) =>
        other.applicationId === rec.applicationId &&
        other.emailType === rec.emailType &&
        other.status === 'SENT'
    );
  };

  const filteredRecords = records.filter((rec) => {
    if (typeFilter !== 'ALL' && rec.emailType !== typeFilter) return false;
    if (statusFilter !== 'ALL' && rec.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matches =
        rec.candidateName.toLowerCase().includes(q) ||
        rec.candidateEmail.toLowerCase().includes(q) ||
        rec.roleTitle.toLowerCase().includes(q) ||
        rec.subject.toLowerCase().includes(q);
      if (!matches) return false;
    }
    return true;
  });

  const handleDownloadStoredAttachment = async (rec: CandidateEmailHistoryRecord) => {
    if (!rec.attachmentPath) return;
    setDownloadingId(rec.id);
    try {
      const signedUrl = await candidateEmailService.getAttachmentSignedUrl(rec.attachmentPath);
      if (signedUrl) {
        const res = await fetch(signedUrl);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = rec.attachmentFilename || 'Offer_Letter.pdf';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (err: any) {
      alert(err?.message || 'Unable to download archived attachment.');
    } finally {
      setDownloadingId(null);
    }
  };

  const getViewHtml = (rec: CandidateEmailHistoryRecord) => {
    if (rec.bodyHtml && rec.bodyHtml.trim()) {
      return rec.bodyHtml.replace(
        'https://reddixrobotics.com/logo.png',
        typeof window !== 'undefined' ? `${window.location.origin}/logo.png` : '/logo.png'
      );
    }
    return buildBrandedDecisionEmailHtml({
      emailType: rec.emailType,
      candidateName: rec.candidateName,
      roleTitle: rec.roleTitle,
      bodyText: rec.bodyText,
      attachmentFilename: rec.attachmentFilename || undefined,
      logoUrl: typeof window !== 'undefined' ? `${window.location.origin}/logo.png` : '/logo.png',
    });
  };

  return (
    <div className="space-y-4">
      {tableMissing && (
        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-3">
          <AlertCircle size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-sm text-amber-300">
              Email History Table Not Yet Provisioned
            </div>
            <p className="mt-1">
              Run the migration{' '}
              <code className="px-1.5 py-0.5 rounded bg-black/40 font-mono">
                supabase/migrations/20261201000000_offer_rejection_email_history.sql
              </code>{' '}
              in your Supabase SQL Editor to persist and display email delivery history.
            </p>
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-secondary)] p-4 rounded-xl border border-[var(--border-strong)]">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="text"
            placeholder="Search by candidate name, email, role, or subject..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] outline-none focus:border-red-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="px-3 py-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] outline-none cursor-pointer"
          >
            <option value="ALL">All Types</option>
            <option value="OFFER">Offer Emails</option>
            <option value="REJECTION">Rejection Emails</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] outline-none cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="SENT">Sent Only</option>
            <option value="FAILED">Failed Only</option>
          </select>

          <Button type="button" variant="outline" size="xs" onClick={onRefresh}>
            <RefreshCw size={13} /> Refresh
          </Button>
        </div>
      </div>

      {/* History Table */}
      <Card className="overflow-hidden border-border bg-surface p-0">
        {loading ? (
          <div className="p-8 text-center text-content-secondary text-sm">
            Loading email history...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-secondary text-content-secondary text-xs uppercase border-b border-border">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Candidate</th>
                  <th className="px-5 py-3.5 font-medium">Role</th>
                  <th className="px-5 py-3.5 font-medium">Type</th>
                  <th className="px-5 py-3.5 font-medium">Subject</th>
                  <th className="px-5 py-3.5 font-medium">Attachment</th>
                  <th className="px-5 py-3.5 font-medium">Date & Time</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredRecords.map((rec) => {
                  const canRetry = rec.status === 'FAILED' && !hasSuccessfulSameType(rec);
                  return (
                    <tr key={rec.id} className="hover:bg-surface-secondary transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-content">{rec.candidateName}</div>
                        <div className="text-xs text-content-tertiary">{rec.candidateEmail}</div>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-content">
                        {rec.roleTitle}
                      </td>
                      <td className="px-5 py-3.5">
                        {rec.emailType === 'OFFER' ? (
                          <Badge variant="success">Offer</Badge>
                        ) : (
                          <Badge variant="neutral">Rejection</Badge>
                        )}
                      </td>
                      <td className="px-5 py-3.5 max-w-[220px]">
                        <div className="text-xs font-medium text-content truncate" title={rec.subject}>
                          {rec.subject}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {rec.attachmentFilename ? (
                          <div className="flex items-center gap-1.5 text-xs text-content-secondary">
                            <FileText size={13} className="text-red-400 shrink-0" />
                            <span className="truncate max-w-[140px]" title={rec.attachmentFilename}>
                              {rec.attachmentFilename}
                            </span>
                            {rec.attachmentPath && (
                              <button
                                type="button"
                                disabled={downloadingId === rec.id}
                                onClick={() => handleDownloadStoredAttachment(rec)}
                                className="p-1 rounded hover:bg-[var(--surface-tertiary)] text-blue-400 cursor-pointer"
                                title="Download archived offer letter PDF"
                              >
                                <Download size={12} />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-content-tertiary">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-content-secondary whitespace-nowrap">
                        {new Date(rec.sentAt || rec.createdAt).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5">
                        {rec.status === 'SENT' ? (
                          <Badge variant="success" dot>
                            Sent
                          </Badge>
                        ) : (
                          <div className="space-y-1">
                            <Badge variant="error" dot>
                              Failed
                            </Badge>
                            {rec.errorMessage && (
                              <div
                                className="text-[11px] text-red-400 max-w-[180px] truncate"
                                title={rec.errorMessage}
                              >
                                {rec.errorMessage}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingRecord(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface-tertiary)] hover:bg-[var(--color-brand)] text-blue-400 hover:text-white transition-all text-xs font-bold cursor-pointer"
                          >
                            <Eye size={13} /> View Email
                          </button>

                          {canRetry && (
                            <button
                              type="button"
                              onClick={() => onRetryFailed(rec)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/30 transition-all text-xs font-bold cursor-pointer"
                            >
                              <RotateCcw size={13} /> Retry
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredRecords.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-10 text-center text-content-tertiary">
                      <History size={28} className="mx-auto mb-2 opacity-30" />
                      <div className="text-sm font-medium">No email history records found</div>
                      <p className="text-xs mt-1">
                        Offer letters and rejection emails sent from Applications will appear here.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* View Sent / Failed Email Modal */}
      {viewingRecord && (
        <div
          className="fixed inset-0 z-[99995] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setViewingRecord(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Email Content Details"
            className="bg-[var(--bg-primary)] border border-[var(--border-strong)] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[var(--border-strong)] bg-[var(--surface-secondary)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Mail size={20} className="text-red-500" />
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    {viewingRecord.subject}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    To: {viewingRecord.candidateName} ({viewingRecord.candidateEmail}) •{' '}
                    {viewingRecord.roleTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[var(--surface-secondary)] p-3.5 rounded-xl border border-[var(--border-strong)]">
                <div>
                  <span className="text-[var(--text-muted)] block">Email Type</span>
                  <span className="font-bold text-[var(--text-primary)]">
                    {viewingRecord.emailType === 'OFFER' ? 'Offer Letter' : 'Rejection Update'}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block">Delivery Status</span>
                  <span
                    className={`font-bold flex items-center gap-1 ${
                      viewingRecord.status === 'SENT' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {viewingRecord.status === 'SENT' ? (
                      <CheckCircle2 size={12} />
                    ) : (
                      <XCircle size={12} />
                    )}
                    {viewingRecord.status}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block">Timestamp</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {new Date(viewingRecord.sentAt || viewingRecord.createdAt).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block">Attachment</span>
                  <span className="font-semibold text-[var(--text-primary)] truncate block">
                    {viewingRecord.attachmentFilename
                      ? `${viewingRecord.attachmentFilename} (${formatBytes(viewingRecord.attachmentSize)})`
                      : 'None'}
                  </span>
                </div>
              </div>

              {viewingRecord.errorMessage && (
                <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-xs text-red-200">
                  <strong>Failure Reason:</strong> {viewingRecord.errorMessage}
                </div>
              )}

              <div className="bg-zinc-900 rounded-xl border border-[var(--border-strong)] p-3">
                <iframe
                  srcDoc={getViewHtml(viewingRecord)}
                  title="Stored Email Content"
                  className="w-full h-[460px] bg-white rounded-lg"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[var(--border-strong)] bg-[var(--surface-secondary)] flex items-center justify-between">
              <div>
                {viewingRecord.attachmentPath && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => handleDownloadStoredAttachment(viewingRecord)}
                  >
                    <Download size={13} /> Download Offer PDF
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {viewingRecord.status === 'FAILED' && !hasSuccessfulSameType(viewingRecord) && (
                  <Button
                    type="button"
                    variant="primary"
                    size="xs"
                    onClick={() => {
                      const rec = viewingRecord;
                      setViewingRecord(null);
                      onRetryFailed(rec);
                    }}
                  >
                    <RotateCcw size={13} /> Retry Send
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setViewingRecord(null)}
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
