import React, { useState, useEffect } from 'react';
import { Calendar, Clock, Video, X, Send, AlertCircle, CheckCircle2, User, Mail, Briefcase } from 'lucide-react';
import type { ApplicationData } from '@/features/admin/services/apiService';
import { candidateEmailService } from '@/features/admin/services/candidateEmailService';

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
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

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

      setStatusMessage({ 
        type: 'success', 
        text: `Interview scheduled! Invitation email sent to ${application.email}.` 
      });

      setTimeout(() => {
        onClose();
      }, 1200);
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
            <div className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
              statusMessage.type === 'success' 
                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300' 
                : 'bg-red-950/40 border-red-500/30 text-red-300'
            }`}>
              {statusMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{statusMessage.text}</span>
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
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMeetingLink('https://meet.google.com/')}
                  className="text-[10px] font-bold text-[var(--color-brand)] hover:underline"
                >
                  + Google Meet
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
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-[var(--border-strong)]">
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
              {isSubmitting ? 'Sending Invite...' : 'Send Invite & Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
