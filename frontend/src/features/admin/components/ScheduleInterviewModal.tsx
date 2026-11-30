import React, { useState, useEffect } from 'react';
import { Calendar, Clock, Video, X, Send, AlertCircle, CheckCircle2, User, Mail, Briefcase, ExternalLink } from 'lucide-react';
import type { ApplicationData } from '@/features/admin/services/apiService';
import { candidateEmailService, buildGmailComposeUrl } from '@/features/admin/services/candidateEmailService';

interface ScheduleInterviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  application: ApplicationData | null;
  onScheduled: (appId: string, data: { date: string; time: string; meetingLink: string; notes?: string }) => Promise<void>;
}

export default function ScheduleInterviewModal({
  isOpen,
  onClose,
  application,
  onScheduled
}: ScheduleInterviewModalProps) {
  // Tomorrow's date formatted as YYYY-MM-DD
  const getDefaultDate = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  };

  const [date, setDate] = useState(getDefaultDate());
  const [time, setTime] = useState('11:00 AM');
  const [meetingLink, setMeetingLink] = useState('');
  const [notes, setNotes] = useState('Please have your resume and code samples or project portfolio ready for screen sharing.');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ 
    type: 'success' | 'warning' | 'error'; 
    text: string;
    gmailUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDate(getDefaultDate());
      setTime('11:00 AM');
      setMeetingLink('');
      setNotes('Please have your resume and code samples or project portfolio ready for screen sharing.');
      setStatusMessage(null);
    }
  }, [isOpen, application]);

  if (!isOpen || !application) return null;

  const opportunityTitle = application.internship?.title || application.job?.title || (application.type === 'GENERAL' ? 'General Position' : 'Internship');

  const getPreviewText = () => {
    return `Dear ${application.name},

Thank you for applying for the ${opportunityTitle} position at Reddix Robotics. We are pleased to invite you for an interview!

Interview Details:
- Role: ${opportunityTitle}
- Date: ${date}
- Time: ${time} IST
- Meeting Link: ${meetingLink || '[Meeting Link]'}

${notes ? `Note from the team: ${notes}\n\n` : ''}Please join the meeting link on time. We look forward to speaking with you!

Warm regards,
Talent Acquisition Team
Reddix Robotics Private Limited
Kukatpally, Hyderabad, Telangana`;
  };

  const directGmailUrl = buildGmailComposeUrl(
    application.email,
    `Interview Scheduled: ${opportunityTitle} at Reddix Robotics`,
    getPreviewText()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !time || !meetingLink.trim()) {
      setStatusMessage({ type: 'error', text: 'Please fill in the interview date, time, and meeting link.' });
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      // 1. Send interview email to candidate
      const emailRes = await candidateEmailService.sendInterviewInvitation({
        applicantName: application.name,
        email: application.email,
        opportunity: opportunityTitle,
        date,
        time,
        meetingLink: meetingLink.trim(),
        notes: notes.trim()
      });

      // 2. Update application status and database record
      await onScheduled(application.id, {
        date,
        time,
        meetingLink: meetingLink.trim(),
        notes: notes.trim()
      });

      if (emailRes.isMock) {
        setStatusMessage({ 
          type: 'warning', 
          text: `Status updated to Schedule Interview! Server automated key (RESEND_API_KEY) is not active in Supabase secrets.`,
          gmailUrl: emailRes.gmailUrl
        });
      } else if (emailRes.success) {
        setStatusMessage({ 
          type: 'success', 
          text: `Interview scheduled! Invitation email successfully delivered to ${application.email}.` 
        });
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        setStatusMessage({
          type: 'warning',
          text: `Status saved as Schedule Interview. Server email note: ${emailRes.message}`,
          gmailUrl: emailRes.gmailUrl
        });
      }
    } catch (err: any) {
      console.error('Failed to schedule interview:', err);
      setStatusMessage({ type: 'error', text: err.message || 'Failed to schedule interview.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[99999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 select-none animate-in fade-in"
      onClick={onClose}
    >
      <div 
        className="bg-[var(--bg-primary)] border border-[var(--border-strong)] rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-strong)] flex items-center justify-between bg-[var(--surface-secondary)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--color-brand)]/10 text-[var(--color-brand)] flex items-center justify-center">
              <Calendar size={20} />
            </div>
            <div>
              <h3 className="font-bold text-lg text-[var(--text-primary)]">Schedule Interview</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Send an official interview invitation with meeting details
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-[var(--surface-tertiary)] transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Candidate Information Pill */}
        <div className="px-6 py-3 bg-[var(--surface-tertiary)] border-b border-[var(--border-strong)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <User size={14} className="text-[var(--color-brand)]" />
            <span className="font-bold text-[var(--text-primary)]">{application.name}</span>
            <span className="text-[var(--text-muted)]">({application.email})</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold text-[var(--color-brand)]">
            <Briefcase size={14} />
            <span>{opportunityTitle}</span>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          
          {statusMessage && (
            <div className={`p-3.5 rounded-xl border flex flex-col gap-2 text-xs font-semibold ${
              statusMessage.type === 'success' 
                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300' 
                : statusMessage.type === 'warning'
                ? 'bg-amber-950/40 border-amber-500/30 text-amber-300'
                : 'bg-red-950/40 border-red-500/30 text-red-300'
            }`}>
              <div className="flex items-start gap-2">
                {statusMessage.type === 'success' && <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />}
                {statusMessage.type === 'warning' && <AlertCircle size={16} className="text-amber-400 shrink-0 mt-0.5" />}
                {statusMessage.type === 'error' && <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />}
                <span className="leading-tight">{statusMessage.text}</span>
              </div>
              
              {statusMessage.gmailUrl && (
                <div className="pt-2 border-t border-amber-500/30 flex items-center justify-between flex-wrap gap-2">
                  <span className="text-[11px] text-amber-200/90 font-normal">
                    Send directly from your company Gmail in 1 click:
                  </span>
                  <a
                    href={statusMessage.gmailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 shadow transition-all cursor-pointer"
                  >
                    <Mail size={13} /> Open in Gmail & Send &rarr;
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Date and Time Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
                <Calendar size={14} className="text-[var(--color-brand)]" />
                Interview Date
              </label>
              <input
                type="date"
                required
                value={date}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)] text-[var(--text-primary)] font-semibold text-sm outline-none focus:border-[var(--color-brand)]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
                <Clock size={14} className="text-[var(--color-brand)]" />
                Interview Time (IST)
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 11:00 AM or 03:30 PM"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)] text-[var(--text-primary)] font-semibold text-sm outline-none focus:border-[var(--color-brand)]"
              />
            </div>
          </div>

          {/* Meeting Link */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Video size={14} className="text-[var(--color-brand)]" />
                Meeting Link (Google Meet / Zoom / Teams)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMeetingLink('https://meet.google.com/new')}
                  className="text-[10px] font-bold text-[var(--color-brand)] hover:underline flex items-center gap-1"
                >
                  <ExternalLink size={10} /> Create Google Meet
                </button>
              </div>
            </div>
            <input
              type="url"
              required
              placeholder="https://meet.google.com/abc-defg-hij"
              value={meetingLink}
              onChange={(e) => setMeetingLink(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)] text-[var(--text-primary)] font-mono text-sm outline-none focus:border-[var(--color-brand)]"
            />
          </div>

          {/* Notes / Special Instructions */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
              Candidate Notes / Preparation Instructions
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any specific topics, links, or prerequisites the candidate should prepare..."
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs outline-none focus:border-[var(--color-brand)] resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-between gap-3 border-t border-[var(--border-strong)] flex-wrap">
            <a
              href={directGmailUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--surface-tertiary)] hover:bg-[var(--surface-secondary)] text-[var(--text-primary)] border border-[var(--border-strong)] flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Open full invitation in Gmail directly"
            >
              <Mail size={14} className="text-red-500" />
              Preview in Gmail
            </a>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-tertiary)] border border-transparent transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[var(--color-brand)] text-white hover:opacity-90 flex items-center gap-2 shadow-lg shadow-red-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                <Send size={14} />
                {isSubmitting ? 'Scheduling...' : 'Save & Send Invite'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
