/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Eye,
  Mail,
  Monitor,
  RefreshCw,
  Send,
  Smartphone,
  User,
  X,
  XCircle,
} from 'lucide-react';
import type { ApplicationData } from '@/features/admin/services/apiService';
import {
  candidateEmailService,
  type CandidateEmailHistoryRecord,
} from '@/features/admin/services/candidateEmailService';
import {
  buildBrandedDecisionEmailHtml,
  buildRejectionEmailBody,
  REJECTION_EMAIL_SUBJECT,
} from '@/features/admin/utils/candidateEmailTemplates';
import { Badge, Button } from '@/components/ui';

interface RejectionEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  application: ApplicationData | null;
  initialSubject?: string;
  initialBody?: string;
  alreadySentRecord?: CandidateEmailHistoryRecord | null;
  onSuccess: (result: {
    applicationId: string;
    updatedStatus: string;
    historyRecord?: CandidateEmailHistoryRecord | null;
    messageId?: string;
  }) => void;
  onFailure?: (historyRecord?: CandidateEmailHistoryRecord | null) => void;
}

export default function RejectionEmailModal({
  isOpen,
  onClose,
  application,
  initialSubject,
  initialBody,
  alreadySentRecord,
  onSuccess,
  onFailure,
}: RejectionEmailModalProps) {
  const [subject, setSubject] = useState(REJECTION_EMAIL_SUBJECT);
  const [bodyText, setBodyText] = useState('');
  const [mode, setMode] = useState<'EDIT' | 'PREVIEW'>('EDIT');
  const [previewViewport, setPreviewViewport] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const roleTitle =
    application?.internship?.title ||
    application?.job?.title ||
    (application?.type === 'GENERAL' ? 'General Application' : 'Internship');

  useEffect(() => {
    if (isOpen && application) {
      setSubject(initialSubject || REJECTION_EMAIL_SUBJECT);
      setBodyText(initialBody || buildRejectionEmailBody(application.name, roleTitle));
      setMode('EDIT');
      setPreviewViewport('DESKTOP');
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen, application, initialSubject, initialBody, roleTitle]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isSending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSending, onClose]);

  if (!isOpen || !application) return null;

  const isDuplicateBlocked = Boolean(alreadySentRecord);

  const handleResetTemplate = () => {
    setSubject(REJECTION_EMAIL_SUBJECT);
    setBodyText(buildRejectionEmailBody(application.name, roleTitle));
    setErrorMsg(null);
  };

  const handleSendEmail = async () => {
    if (isDuplicateBlocked || isSending) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!subject.trim()) {
      setErrorMsg('Email subject cannot be empty.');
      return;
    }
    if (!bodyText.trim()) {
      setErrorMsg('Email body cannot be empty.');
      return;
    }

    setIsSending(true);
    try {
      const result = await candidateEmailService.sendDecisionEmail({
        applicationId: application.id,
        candidateName: application.name,
        candidateEmail: application.email,
        roleTitle,
        emailType: 'REJECTION',
        subject: subject.trim(),
        bodyText: bodyText.trim(),
      });

      if (!result.success) {
        setErrorMsg(result.error || 'Failed to send rejection email.');
        if (onFailure) onFailure(result.historyRecord);
        return;
      }

      setSuccessMsg(
        `Application update email successfully sent to ${application.email}. Candidate status updated to Rejected.`
      );
      onSuccess({
        applicationId: application.id,
        updatedStatus: result.updatedStatus || 'REJECTED',
        historyRecord: result.historyRecord,
        messageId: result.messageId,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while sending rejection email.');
    } finally {
      setIsSending(false);
    }
  };

  const previewHtml = buildBrandedDecisionEmailHtml({
    emailType: 'REJECTION',
    candidateName: application.name,
    roleTitle,
    bodyText,
    logoUrl: typeof window !== 'undefined' ? `${window.location.origin}/logo.png` : '/logo.png',
  });

  return (
    <div
      className="fixed inset-0 z-[99990] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in"
      onClick={() => !isSending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Send Rejection Email"
        className="bg-[var(--bg-primary)] border border-[var(--border-strong)] rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-strong)] bg-[var(--surface-secondary)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-zinc-700/30 text-red-400 flex items-center justify-center border border-[var(--border-strong)]">
              <XCircle size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)] leading-tight">
                Send Rejection Email
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Customize subject and message, preview layout, and confirm before sending
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-[var(--surface-tertiary)] transition-colors cursor-pointer disabled:opacity-40"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
          {/* Candidate Details Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)]">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold flex items-center gap-1">
                <User size={12} /> Candidate Name
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)] mt-1 truncate">
                {application.name}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold flex items-center gap-1">
                <Mail size={12} /> Candidate Email
              </div>
              <div className="text-sm font-semibold text-[var(--text-primary)] mt-1 truncate">
                {application.email}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold flex items-center gap-1">
                <Briefcase size={12} /> Applied Role
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)] mt-1 truncate">
                {roleTitle}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                Decision Action
              </div>
              <div className="mt-1">
                <Badge variant="error" dot>
                  Rejected
                </Badge>
              </div>
            </div>
          </div>

          {/* Duplicate Prevention Alert */}
          {isDuplicateBlocked && alreadySentRecord && (
            <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 text-amber-200 flex items-start gap-3 text-xs">
              <AlertCircle size={18} className="text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-sm text-amber-300">Rejection Email Already Sent</div>
                <p className="mt-1 leading-relaxed text-amber-200/90">
                  A rejection update was already sent to{' '}
                  <strong>{alreadySentRecord.candidateEmail}</strong> on{' '}
                  <strong>
                    {new Date(alreadySentRecord.sentAt || alreadySentRecord.createdAt).toLocaleString()}
                  </strong>
                  . Duplicate sending is prevented. View the sent message in{' '}
                  <strong>Email History</strong>.
                </p>
              </div>
            </div>
          )}

          {/* Error / Success Banners */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs font-semibold flex items-start gap-2.5">
              <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-start gap-2.5">
              <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-emerald-300">Email Sent Successfully</div>
                <p className="mt-0.5">{successMsg}</p>
              </div>
            </div>
          )}

          {mode === 'EDIT' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Email Subject (Editable)
                </label>
                <button
                  type="button"
                  disabled={isSending || isDuplicateBlocked}
                  onClick={handleResetTemplate}
                  className="text-xs font-semibold text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <RefreshCw size={12} /> Reset Default Template
                </button>
              </div>
              <input
                type="text"
                value={subject}
                disabled={isSending || isDuplicateBlocked || Boolean(successMsg)}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)] text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-red-500 disabled:opacity-60"
              />

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                  Email Body (Editable)
                </label>
                <textarea
                  rows={12}
                  value={bodyText}
                  disabled={isSending || isDuplicateBlocked || Boolean(successMsg)}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] leading-relaxed outline-none focus:border-red-500 font-sans disabled:opacity-60"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)]">
                <div className="text-xs space-y-0.5">
                  <div>
                    <span className="text-[var(--text-muted)] font-semibold">To:</span>{' '}
                    <span className="font-bold text-[var(--text-primary)]">{application.email}</span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] font-semibold">Subject:</span>{' '}
                    <span className="font-bold text-[var(--text-primary)]">{subject}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 bg-[var(--bg-primary)] p-1 rounded-lg border border-[var(--border-strong)]">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('DESKTOP')}
                    className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      previewViewport === 'DESKTOP'
                        ? 'bg-red-600 text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Monitor size={13} /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('MOBILE')}
                    className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      previewViewport === 'MOBILE'
                        ? 'bg-red-600 text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Smartphone size={13} /> Mobile
                  </button>
                </div>
              </div>

              <div className="bg-zinc-900 rounded-xl border border-[var(--border-strong)] p-4 flex justify-center overflow-auto">
                <iframe
                  srcDoc={previewHtml}
                  title="Rejection Email Preview"
                  className={`bg-white rounded-lg shadow-xl border border-zinc-700 transition-all duration-200 ${
                    previewViewport === 'MOBILE' ? 'w-[375px] h-[540px]' : 'w-full max-w-[660px] h-[540px]'
                  }`}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--border-strong)] bg-[var(--surface-secondary)] flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSending}
            onClick={onClose}
          >
            {successMsg ? 'Close' : 'Cancel'}
          </Button>

          {!successMsg && (
            <div className="flex items-center gap-3 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSending}
                onClick={() => setMode((m) => (m === 'EDIT' ? 'PREVIEW' : 'EDIT'))}
              >
                <Eye size={15} />
                {mode === 'EDIT' ? 'Preview Email' : 'Back to Edit'}
              </Button>

              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={isSending}
                disabled={isSending || isDuplicateBlocked}
                onClick={handleSendEmail}
              >
                <Send size={15} />
                {isSending ? 'Sending Email...' : 'Send Email'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
