/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Mail,
  Monitor,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Upload,
  User,
  Briefcase,
  X,
} from 'lucide-react';
import type { ApplicationData } from '@/features/admin/services/apiService';
import {
  candidateEmailService,
  type CandidateEmailHistoryRecord,
} from '@/features/admin/services/candidateEmailService';
import {
  buildBrandedDecisionEmailHtml,
  buildOfferEmailBody,
  formatBytes,
  OFFER_EMAIL_SUBJECT,
  validateOfferPdfFile,
} from '@/features/admin/utils/candidateEmailTemplates';
import ResumePreviewModal from '@/features/admin/components/ResumePreviewModal';
import { Badge, Button } from '@/components/ui';

interface OfferLetterEmailModalProps {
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

export default function OfferLetterEmailModal({
  isOpen,
  onClose,
  application,
  initialSubject,
  initialBody,
  alreadySentRecord,
  onSuccess,
  onFailure,
}: OfferLetterEmailModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [subject, setSubject] = useState(OFFER_EMAIL_SUBJECT);
  const [bodyText, setBodyText] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfDataUri, setPdfDataUri] = useState<string | null>(null);
  const [showPdfViewer, setShowPdfViewer] = useState(false);

  const [mode, setMode] = useState<'EDIT' | 'PREVIEW'>('EDIT');
  const [previewViewport, setPreviewViewport] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const roleTitle =
    application?.internship?.title ||
    application?.job?.title ||
    (application?.type === 'GENERAL' ? 'General Internship' : 'Internship');

  useEffect(() => {
    if (isOpen && application) {
      setSubject(initialSubject || OFFER_EMAIL_SUBJECT);
      setBodyText(initialBody || buildOfferEmailBody(application.name, roleTitle));
      setPdfFile(null);
      setPdfDataUri(null);
      setShowPdfViewer(false);
      setMode('EDIT');
      setPreviewViewport('DESKTOP');
      setErrorMsg(null);
      setSuccessMsg(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, [isOpen, application, initialSubject, initialBody, roleTitle]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !showPdfViewer && !isSending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, showPdfViewer, isSending, onClose]);

  if (!isOpen || !application) return null;

  const isDuplicateBlocked = Boolean(alreadySentRecord);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = await validateOfferPdfFile(file);
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Invalid PDF file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Read as Data URI so ResumePreviewModal can render via HTML5 Canvas without downloads
    const reader = new FileReader();
    reader.onload = () => {
      setPdfDataUri(typeof reader.result === 'string' ? reader.result : null);
      setPdfFile(file);
    };
    reader.onerror = () => {
      setErrorMsg('Could not read the selected PDF file.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePdf = () => {
    setPdfFile(null);
    setPdfDataUri(null);
    setShowPdfViewer(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadPdf = () => {
    if (!pdfFile) return;
    const blobUrl = URL.createObjectURL(pdfFile);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = pdfFile.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  };

  const handleResetTemplate = () => {
    setSubject(OFFER_EMAIL_SUBJECT);
    setBodyText(buildOfferEmailBody(application.name, roleTitle));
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
    if (!pdfFile) {
      setErrorMsg('Please upload the official Offer Letter PDF before sending.');
      return;
    }

    setIsSending(true);
    try {
      const result = await candidateEmailService.sendDecisionEmail({
        applicationId: application.id,
        candidateName: application.name,
        candidateEmail: application.email,
        roleTitle,
        emailType: 'OFFER',
        subject: subject.trim(),
        bodyText: bodyText.trim(),
        attachmentFile: pdfFile,
      });

      if (!result.success) {
        setErrorMsg(result.error || 'Failed to deliver offer letter email.');
        if (onFailure) onFailure(result.historyRecord);
        return;
      }

      setSuccessMsg(
        `Offer Letter email successfully sent to ${application.email}! Candidate status updated to Selected / Offer Sent.`
      );
      onSuccess({
        applicationId: application.id,
        updatedStatus: result.updatedStatus || 'OFFERED',
        historyRecord: result.historyRecord,
        messageId: result.messageId,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while sending offer letter email.');
    } finally {
      setIsSending(false);
    }
  };

  const previewHtml = buildBrandedDecisionEmailHtml({
    emailType: 'OFFER',
    candidateName: application.name,
    roleTitle,
    bodyText,
    attachmentFilename: pdfFile?.name || 'Offer_Letter.pdf (Upload Required)',
    logoUrl: typeof window !== 'undefined' ? `${window.location.origin}/logo.png` : '/logo.png',
  });

  return (
    <>
      <div
        className="fixed inset-0 z-[99990] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in"
        onClick={() => !isSending && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Send Internship Offer Letter"
          className="bg-[var(--bg-primary)] border border-[var(--border-strong)] rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-[var(--border-strong)] bg-[var(--surface-secondary)] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-600/15 text-red-500 flex items-center justify-center border border-red-500/25">
                <Mail size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)] leading-tight">
                  Send Offer Letter Email
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Review template, attach official PDF offer letter, preview and send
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

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
            {/* Candidate Details Card */}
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
                  <Briefcase size={12} /> Internship Role
                </div>
                <div className="text-sm font-bold text-[var(--text-primary)] mt-1 truncate">
                  {roleTitle}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                  Selection Status
                </div>
                <div className="mt-1">
                  <Badge variant="success" dot>
                    Selected
                  </Badge>
                </div>
              </div>
            </div>

            {/* Duplicate Send Prevention Alert */}
            {isDuplicateBlocked && alreadySentRecord && (
              <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 text-amber-200 flex items-start gap-3 text-xs">
                <AlertCircle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm text-amber-300">
                    Offer Letter Already Sent
                  </div>
                  <p className="mt-1 leading-relaxed text-amber-200/90">
                    An official offer letter email was already sent to{' '}
                    <strong>{alreadySentRecord.candidateEmail}</strong> on{' '}
                    <strong>
                      {new Date(alreadySentRecord.sentAt || alreadySentRecord.createdAt).toLocaleString()}
                    </strong>{' '}
                    ({alreadySentRecord.attachmentFilename || 'PDF attached'}). To prevent
                    accidental duplicate emails, re-sending is disabled. You can view the full
                    record in the <strong>Email History</strong> tab.
                  </p>
                </div>
              </div>
            )}

            {/* Status Banners */}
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
                  <div className="text-sm font-bold text-emerald-300">Delivered Successfully</div>
                  <p className="mt-0.5">{successMsg}</p>
                </div>
              </div>
            )}

            {mode === 'EDIT' ? (
              <div className="space-y-5">
                {/* Offer Letter PDF Upload Section */}
                <div className="p-4 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-secondary)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                        <FileText size={16} className="text-red-500" />
                        Official Offer Letter PDF
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/30">
                          Mandatory
                        </span>
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Upload the signed offer letter (.pdf only, max 10 MB) to attach to this email.
                      </p>
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={handleFileSelected}
                      className="hidden"
                      data-testid="offer-pdf-input"
                    />

                    {!pdfFile && !isDuplicateBlocked && !successMsg && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={14} /> Upload PDF
                      </Button>
                    )}
                  </div>

                  {pdfFile ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--bg-primary)] border border-emerald-500/40">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                          <FileCheck2 size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {pdfFile.name}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            PDF Document • {formatBytes(pdfFile.size)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setShowPdfViewer(true)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[var(--surface-tertiary)] hover:bg-[var(--surface-secondary)] text-[var(--text-primary)] border border-[var(--border-strong)] flex items-center gap-1 cursor-pointer"
                        >
                          <Eye size={13} /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadPdf}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[var(--surface-tertiary)] hover:bg-[var(--surface-secondary)] text-[var(--text-primary)] border border-[var(--border-strong)] flex items-center gap-1 cursor-pointer"
                        >
                          <Download size={13} /> Download
                        </button>
                        {!isSending && !successMsg && (
                          <button
                            type="button"
                            onClick={handleRemovePdf}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-red-950/40 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Trash2 size={13} /> Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => !isDuplicateBlocked && !successMsg && fileInputRef.current?.click()}
                      className="border-2 border-dashed border-[var(--border-strong)] hover:border-red-500/60 rounded-xl p-5 text-center cursor-pointer transition-colors"
                    >
                      <Upload size={22} className="mx-auto mb-1.5 text-[var(--text-muted)]" />
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        Click &ldquo;Upload PDF&rdquo; or here to select offer letter PDF
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Only .pdf files up to 10 MB are supported
                      </div>
                    </div>
                  )}
                </div>

                {/* Subject & Body Template */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Email Subject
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
                      Email Body
                    </label>
                    <textarea
                      rows={11}
                      value={bodyText}
                      disabled={isSending || isDuplicateBlocked || Boolean(successMsg)}
                      onChange={(e) => setBodyText(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] leading-relaxed outline-none focus:border-red-500 font-sans disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* Branded Email Preview Mode */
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
                    <div>
                      <span className="text-[var(--text-muted)] font-semibold">Attachment:</span>{' '}
                      <span className={pdfFile ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                        {pdfFile ? `${pdfFile.name} (${formatBytes(pdfFile.size)})` : 'No PDF attached yet'}
                      </span>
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
                    title="Offer Letter Email Preview"
                    className={`bg-white rounded-lg shadow-xl border border-zinc-700 transition-all duration-200 ${
                      previewViewport === 'MOBILE' ? 'w-[375px] h-[560px]' : 'w-full max-w-[660px] h-[560px]'
                    }`}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer Action Buttons */}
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
                  variant="primary"
                  size="sm"
                  loading={isSending}
                  disabled={isSending || isDuplicateBlocked || !pdfFile}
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

      {/* Inline PDF Canvas Previewer (Does NOT trigger browser download) */}
      {showPdfViewer && pdfDataUri && (
        <ResumePreviewModal
          isOpen={showPdfViewer}
          onClose={() => setShowPdfViewer(false)}
          resumeUrl={pdfDataUri}
          applicantName={`${application.name} — Offer Letter (${pdfFile?.name || 'PDF'})`}
          email={application.email}
          phone={application.phone}
          opportunity={roleTitle}
        />
      )}
    </>
  );
}
