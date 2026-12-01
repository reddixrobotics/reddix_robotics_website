/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-floating-promises, @typescript-eslint/no-misused-promises, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/restrict-template-expressions */
import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ApplicationData, WorkshopRegistrationData } from '@/features/admin/services/apiService';
import { applicationService } from '@/features/admin/services/apiService';
import { Badge, Card } from '@/components/ui';
import {
  AlertCircle,
  Calendar,
  CheckCircle,
  CheckCircle2,
  Eye,
  History,
  MapPin,
  XCircle,
} from 'lucide-react';
import ResumePreviewModal from '@/features/admin/components/ResumePreviewModal';
import ScheduleInterviewModal from '@/features/admin/components/ScheduleInterviewModal';
import OfferLetterEmailModal from '@/features/admin/components/OfferLetterEmailModal';
import RejectionEmailModal from '@/features/admin/components/RejectionEmailModal';
import AdminEmailHistorySection from '@/features/admin/components/AdminEmailHistorySection';
import {
  candidateEmailService,
  type CandidateEmailHistoryRecord,
} from '@/features/admin/services/candidateEmailService';

interface ResumeModalState {
  isOpen: boolean;
  url: string;
  applicantName: string;
  email: string;
  phone?: string;
  opportunity: string;
}

type ActiveTab = 'INTERNSHIPS' | 'JOBS' | 'GENERAL' | 'WORKSHOPS' | 'EMAIL_HISTORY';

interface AdminApplicationsProps {
  defaultTab?: ActiveTab;
}

export default function AdminApplications({ defaultTab }: AdminApplicationsProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabFromQuery = searchParams.get('tab') === 'history' ? 'EMAIL_HISTORY' : undefined;

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    defaultTab || initialTabFromQuery || 'INTERNSHIPS'
  );
  const [applications, setApplications] = useState<ApplicationData[]>([]);
  const [registrations, setRegistrations] = useState<WorkshopRegistrationData[]>([]);
  const [emailHistory, setEmailHistory] = useState<CandidateEmailHistoryRecord[]>([]);
  const [historyTableMissing, setHistoryTableMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Sync defaultTab prop if route changes (e.g., /admin/email-history vs /admin/applications)
  useEffect(() => {
    if (defaultTab) {
      setActiveTab(defaultTab);
    } else if (searchParams.get('tab') === 'history') {
      setActiveTab('EMAIL_HISTORY');
    }
  }, [defaultTab, searchParams]);

  // In-app Resume Preview Modal State (Shows resume directly without downloading)
  const [resumeModal, setResumeModal] = useState<ResumeModalState>({
    isOpen: false,
    url: '',
    applicantName: '',
    email: '',
    phone: '',
    opportunity: '',
  });

  // Schedule Interview Modal State
  const [scheduleModal, setScheduleModal] = useState<{
    isOpen: boolean;
    app: ApplicationData | null;
  }>({
    isOpen: false,
    app: null,
  });

  // Pass -> Offer Letter Modal State
  const [offerModal, setOfferModal] = useState<{
    isOpen: boolean;
    app: ApplicationData | null;
    initialSubject?: string;
    initialBody?: string;
  }>({
    isOpen: false,
    app: null,
  });

  // Rejected -> Rejection Email Modal State
  const [rejectionModal, setRejectionModal] = useState<{
    isOpen: boolean;
    app: ApplicationData | null;
    initialSubject?: string;
    initialBody?: string;
  }>({
    isOpen: false,
    app: null,
  });

  // Toast feedback state
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'info' | 'error' | 'warning';
  } | null>(null);

  const showToast = (
    message: string,
    type: 'success' | 'info' | 'error' | 'warning' = 'success'
  ) => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 6000);
  };

  const fetchEmailHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const { records, tableMissing } = await candidateEmailService.getEmailHistory();
      setEmailHistory(records);
      setHistoryTableMissing(Boolean(tableMissing));
    } catch (err) {
      console.error('Error fetching email history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [appsRes, regRes] = await Promise.all([
        applicationService.getAllApplications(),
        applicationService.getAllWorkshopRegistrations(),
      ]);
      setApplications(appsRes);
      setRegistrations(regRes);
    } catch (error) {
      console.error('Error fetching applications data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    fetchEmailHistory();
  }, [fetchData, fetchEmailHistory]);

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab === 'EMAIL_HISTORY') {
      setSearchParams({ tab: 'history' });
    } else if (searchParams.get('tab')) {
      setSearchParams({});
    }
  };

  // Normalize DB status for display
  const normalizeStatus = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'SCHEDULE_INTERVIEW' || s === 'INTERVIEWING' || s === 'INTERVIEW_SCHEDULED') {
      return 'INTERVIEW_SCHEDULED';
    }
    if (s === 'PASSED' || s === 'ACCEPTED' || s === 'OFFERED' || s === 'SELECTED' || s === 'OFFER_SENT') {
      return 'OFFERED';
    }
    if (s === 'REJECTED') {
      return 'REJECTED';
    }
    return 'RECEIVED';
  };

  const getSentEmailRecord = (
    applicationId: string,
    emailType: 'OFFER' | 'REJECTION'
  ): CandidateEmailHistoryRecord | null => {
    return (
      emailHistory.find(
        (rec) =>
          rec.applicationId === applicationId &&
          rec.emailType === emailType &&
          rec.status === 'SENT'
      ) || null
    );
  };

  // Opens Offer Letter composer modal without changing DB status or sending any email automatically
  const handleOpenPassModal = (app: ApplicationData, prefillSubject?: string, prefillBody?: string) => {
    setOfferModal({
      isOpen: true,
      app,
      initialSubject: prefillSubject,
      initialBody: prefillBody,
    });
  };

  // Opens Rejection Email composer modal without changing DB status or sending any email automatically
  const handleOpenRejectionModal = (app: ApplicationData, prefillSubject?: string, prefillBody?: string) => {
    setRejectionModal({
      isOpen: true,
      app,
      initialSubject: prefillSubject,
      initialBody: prefillBody,
    });
  };

  const handleOfferSentSuccess = (result: {
    applicationId: string;
    updatedStatus: string;
    historyRecord?: CandidateEmailHistoryRecord | null;
  }) => {
    setApplications((prev) =>
      prev.map((a) =>
        a.id === result.applicationId ? { ...a, status: result.updatedStatus || 'OFFERED' } : a
      )
    );
    if (result.historyRecord) {
      setEmailHistory((prev) => [result.historyRecord!, ...prev]);
    } else {
      fetchEmailHistory();
    }
    showToast('Offer letter email sent! Candidate status updated to Selected / Offer Sent.', 'success');
  };

  const handleRejectionSentSuccess = (result: {
    applicationId: string;
    updatedStatus: string;
    historyRecord?: CandidateEmailHistoryRecord | null;
  }) => {
    setApplications((prev) =>
      prev.map((a) =>
        a.id === result.applicationId ? { ...a, status: result.updatedStatus || 'REJECTED' } : a
      )
    );
    if (result.historyRecord) {
      setEmailHistory((prev) => [result.historyRecord!, ...prev]);
    } else {
      fetchEmailHistory();
    }
    showToast('Rejection email sent! Candidate status updated to Rejected.', 'success');
  };

  const handleEmailFailureLog = (historyRecord?: CandidateEmailHistoryRecord | null) => {
    if (historyRecord) {
      setEmailHistory((prev) => [historyRecord, ...prev]);
    } else {
      fetchEmailHistory();
    }
  };

  const handleRetryFailedEmail = (rec: CandidateEmailHistoryRecord) => {
    const matchedApp = applications.find((a) => a.id === rec.applicationId);
    const targetApp: ApplicationData = matchedApp || {
      id: rec.applicationId || `retry_${rec.id}`,
      type: 'INTERNSHIP',
      name: rec.candidateName,
      email: rec.candidateEmail,
      phone: '',
      resumeUrl: '',
      status: 'RECEIVED',
      createdAt: rec.createdAt,
      internship: { title: rec.roleTitle },
    };

    if (rec.emailType === 'OFFER') {
      handleOpenPassModal(targetApp, rec.subject, rec.bodyText);
    } else {
      handleOpenRejectionModal(targetApp, rec.subject, rec.bodyText);
    }
  };

  // Called when Interview Schedule Modal is submitted
  const handleInterviewScheduled = async (
    appId: string,
    data: { date: string; time: string; meetingLink: string; notes?: string }
  ) => {
    await applicationService.updateApplicationStatus(appId, 'INTERVIEW_SCHEDULED', {
      interviewDate: data.date,
      interviewTime: data.time,
      meetingLink: data.meetingLink,
      notes: data.notes,
    });

    setApplications((prev) =>
      prev.map((a) => {
        if (a.id === appId) {
          return {
            ...a,
            status: 'INTERVIEW_SCHEDULED',
            interviewDate: data.date,
            interviewTime: data.time,
            meetingLink: data.meetingLink,
          };
        }
        return a;
      })
    );

    showToast('Interview scheduled!', 'success');
  };

  const handleUpdateRegistrationStatus = async (id: string, status: string) => {
    try {
      await applicationService.updateWorkshopRegistrationStatus(id, status);
      setRegistrations(registrations.map((reg) => (reg.id === id ? { ...reg, status } : reg)));
    } catch (error) {
      console.error('Failed to update status', error);
    }
  };

  // Opens the resume directly inside the modal preview
  const handleViewResume = async (app: ApplicationData) => {
    const rawResume = app.resumeUrl || (app as any).resume_url;
    if (!rawResume) {
      alert('No resume attached.');
      return;
    }

    let finalUrl = rawResume;

    if (
      !finalUrl.startsWith('data:') &&
      !finalUrl.startsWith('http://') &&
      !finalUrl.startsWith('https://') &&
      !finalUrl.startsWith('attached_offline:')
    ) {
      const cleanPath = finalUrl.replace(/^\/+/, '');
      try {
        const { supabase } = await import('@/lib/supabase');
        const { data: pubData } = supabase.storage.from('public-media').getPublicUrl(cleanPath);
        if (pubData?.publicUrl) {
          finalUrl = pubData.publicUrl;
        } else {
          const { data: signData } = await supabase.storage
            .from('application-documents')
            .createSignedUrl(cleanPath, 3600);
          if (signData?.signedUrl) finalUrl = signData.signedUrl;
        }
      } catch (err) {
        console.warn('Failed to resolve storage URL:', err);
      }
    }

    setResumeModal({
      isOpen: true,
      url: finalUrl,
      applicantName: app.name,
      email: app.email,
      phone: app.phone,
      opportunity:
        app.internship?.title ||
        app.job?.title ||
        (app.type === 'GENERAL' ? 'General Application' : 'Application'),
    });
  };

  const renderStatusBadge = (app: ApplicationData) => {
    const normalized = normalizeStatus(app.status);
    if (normalized === 'OFFERED') {
      return (
        <Badge variant="success" dot>
          Selected / Offer Sent
        </Badge>
      );
    }
    if (normalized === 'INTERVIEW_SCHEDULED') {
      return (
        <Badge variant="warning" dot>
          Interview Scheduled
        </Badge>
      );
    }
    if (normalized === 'REJECTED') {
      return (
        <Badge variant="error" dot>
          Rejected
        </Badge>
      );
    }
    return (
      <Badge variant="neutral" dot>
        Received
      </Badge>
    );
  };

  const renderApplicationRows = (items: ApplicationData[], categoryLabel: string) => {
    return items.map((app) => {
      const roleTitle =
        app.type === 'JOB'
          ? app.job?.title || 'Job Opening'
          : app.type === 'INTERNSHIP'
          ? app.internship?.title || 'Internship Program'
          : 'General Application';

      const oppLocation =
        app.type === 'JOB'
          ? app.job?.location
          : app.type === 'INTERNSHIP'
          ? app.internship?.location
          : 'Hyderabad, Telangana';

      const locationDisplay = app.location || oppLocation || 'Hyderabad, Telangana';
      const normalized = normalizeStatus(app.status);
      const sentOffer = getSentEmailRecord(app.id, 'OFFER');
      const sentRejection = getSentEmailRecord(app.id, 'REJECTION');
      const isOfferLocked = Boolean(sentOffer) || normalized === 'OFFERED';
      const isRejectionLocked = Boolean(sentRejection) || normalized === 'REJECTED';

      return (
        <tr key={app.id} className="hover:bg-surface-secondary transition-colors">
          <td className="px-6 py-4">
            <div className="font-medium text-content">{app.name}</div>
            <div className="text-content-tertiary text-xs">{app.email}</div>
            <div className="text-content-tertiary text-xs">{app.phone}</div>
            <div className="text-xs flex items-center gap-1 mt-1 font-semibold text-emerald-400">
              <MapPin size={12} className="shrink-0 text-emerald-400" />
              <span>{locationDisplay}</span>
            </div>
          </td>
          <td className="px-6 py-4">
            <div className="font-medium text-content">{roleTitle}</div>
            {oppLocation && (
              <div className="text-content-tertiary text-xs flex items-center gap-1 mt-0.5">
                <MapPin size={11} className="text-[var(--text-muted)] shrink-0" />
                <span>{oppLocation}</span>
              </div>
            )}
            <div className="text-[11px] text-content-tertiary mt-0.5">{categoryLabel}</div>
          </td>
          <td className="px-6 py-4 text-content-secondary">
            <div>{new Date(app.createdAt).toLocaleDateString()}</div>
            {app.interviewDate && (
              <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1 mt-1">
                <Calendar size={11} /> {app.interviewDate} {app.interviewTime && `• ${app.interviewTime}`}
              </div>
            )}
          </td>
          <td className="px-6 py-4">{renderStatusBadge(app)}</td>
          <td className="px-6 py-4 text-right">
            <div className="inline-flex items-center justify-end gap-2 flex-wrap">
              {(app.resumeUrl || (app as any).resume_url) && (
                <button
                  type="button"
                  onClick={() => handleViewResume(app)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--surface-tertiary)] hover:bg-[var(--color-brand)] text-blue-400 hover:text-white transition-all text-xs font-bold cursor-pointer"
                >
                  <Eye size={13} /> View Resume
                </button>
              )}

              <button
                type="button"
                onClick={() => setScheduleModal({ isOpen: true, app })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/30 transition-all text-xs font-bold cursor-pointer"
                title="Schedule Interview"
              >
                <Calendar size={13} /> Interview
              </button>

              <button
                type="button"
                disabled={isOfferLocked}
                onClick={() => handleOpenPassModal(app)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                  isOfferLocked
                    ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400/70 cursor-not-allowed'
                    : 'bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-500/40 cursor-pointer'
                }`}
                title={
                  isOfferLocked
                    ? 'Offer letter already sent (view in Email History)'
                    : 'Pass candidate and compose Offer Letter email'
                }
              >
                <CheckCircle2 size={13} />
                {isOfferLocked ? 'Offer Sent' : 'Pass'}
              </button>

              <button
                type="button"
                disabled={isRejectionLocked}
                onClick={() => handleOpenRejectionModal(app)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                  isRejectionLocked
                    ? 'bg-red-950/30 border-red-500/30 text-red-400/70 cursor-not-allowed'
                    : 'bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border-red-500/40 cursor-pointer'
                }`}
                title={
                  isRejectionLocked
                    ? 'Rejection email already sent (view in Email History)'
                    : 'Reject candidate and compose Rejection email'
                }
              >
                <XCircle size={13} />
                {isRejectionLocked ? 'Rejected' : 'Rejected'}
              </button>
            </div>
          </td>
        </tr>
      );
    });
  };

  const jobsData = applications.filter((a) => a.type === 'JOB');
  const internshipsData = applications.filter((a) => a.type === 'INTERNSHIP');
  const generalData = applications.filter((a) => a.type === 'GENERAL');

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[999999] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-bold border animate-in slide-in-from-top-2 ${
            toast.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
              : toast.type === 'error'
              ? 'bg-red-950/90 border-red-500/50 text-red-200'
              : toast.type === 'warning'
              ? 'bg-amber-950/90 border-amber-500/50 text-amber-200'
              : 'bg-blue-950/90 border-blue-500/50 text-blue-200'
          }`}
        >
          {toast.type === 'success' && <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />}
          {toast.type === 'error' && <AlertCircle size={16} className="text-red-400 shrink-0" />}
          {toast.type === 'warning' && <AlertCircle size={16} className="text-amber-400 shrink-0" />}
          {toast.type === 'info' && <CheckCircle size={16} className="text-blue-400 shrink-0" />}
          <span>{toast.message}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-content">Applications &amp; Candidate Emails</h1>
          <p className="text-[var(--text-secondary)]">
            Review applicants, send offer letters with PDF attachments, send rejection notices, and track email history.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border flex-wrap">
        <button
          onClick={() => handleTabChange('INTERNSHIPS')}
          className={`px-5 py-3 font-medium text-sm transition-colors border-b-2 cursor-pointer ${
            activeTab === 'INTERNSHIPS'
              ? 'border-red-500 text-content'
              : 'border-transparent text-content-secondary hover:text-content'
          }`}
        >
          Internships ({internshipsData.length})
        </button>
        <button
          onClick={() => handleTabChange('JOBS')}
          className={`px-5 py-3 font-medium text-sm transition-colors border-b-2 cursor-pointer ${
            activeTab === 'JOBS'
              ? 'border-red-500 text-content'
              : 'border-transparent text-content-secondary hover:text-content'
          }`}
        >
          Jobs ({jobsData.length})
        </button>
        <button
          onClick={() => handleTabChange('GENERAL')}
          className={`px-5 py-3 font-medium text-sm transition-colors border-b-2 cursor-pointer ${
            activeTab === 'GENERAL'
              ? 'border-red-500 text-content'
              : 'border-transparent text-content-secondary hover:text-content'
          }`}
        >
          General ({generalData.length})
        </button>
        <button
          onClick={() => handleTabChange('WORKSHOPS')}
          className={`px-5 py-3 font-medium text-sm transition-colors border-b-2 cursor-pointer ${
            activeTab === 'WORKSHOPS'
              ? 'border-red-500 text-content'
              : 'border-transparent text-content-secondary hover:text-content'
          }`}
        >
          Workshops ({registrations.length})
        </button>
        <button
          onClick={() => handleTabChange('EMAIL_HISTORY')}
          className={`px-5 py-3 font-medium text-sm transition-colors border-b-2 flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'EMAIL_HISTORY'
              ? 'border-red-500 text-content'
              : 'border-transparent text-content-secondary hover:text-content'
          }`}
        >
          <History size={15} />
          Email History ({emailHistory.length})
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'EMAIL_HISTORY' ? (
        <AdminEmailHistorySection
          records={emailHistory}
          loading={historyLoading}
          tableMissing={historyTableMissing}
          onRefresh={fetchEmailHistory}
          onRetryFailed={handleRetryFailedEmail}
        />
      ) : (
        <Card className="overflow-hidden border-border bg-surface p-0">
          {loading ? (
            <div className="p-8 text-center text-content-secondary">Loading applications...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-secondary text-content-secondary text-xs uppercase border-b border-border">
                  <tr>
                    <th className="px-6 py-4 font-medium">Applicant</th>
                    <th className="px-6 py-4 font-medium">Applied For</th>
                    <th className="px-6 py-4 font-medium">Date</th>
                    <th className="px-6 py-4 font-medium">Status</th>
                    <th className="px-6 py-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {activeTab === 'JOBS' && renderApplicationRows(jobsData, 'Full-time / Job')}
                  {activeTab === 'INTERNSHIPS' && renderApplicationRows(internshipsData, 'Internship')}
                  {activeTab === 'GENERAL' && renderApplicationRows(generalData, 'General')}

                  {activeTab === 'WORKSHOPS' &&
                    registrations.map((reg) => (
                      <tr key={reg.id} className="hover:bg-surface-secondary transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-medium text-content">{reg.name}</div>
                          <div className="text-content-tertiary text-xs">{reg.email}</div>
                          <div className="text-content-tertiary text-xs">{reg.phone}</div>
                        </td>
                        <td className="px-6 py-4 font-medium text-content">
                          {reg.workshop?.title || 'Workshop'}
                        </td>
                        <td className="px-6 py-4 text-content-secondary">
                          {new Date(reg.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4">
                          <select
                            value={reg.status}
                            onChange={(e) => handleUpdateRegistrationStatus(reg.id, e.target.value)}
                            className="bg-surface-tertiary border border-border-strong text-content text-xs rounded px-2.5 py-1.5 focus:ring-red-500 focus:border-red-500"
                          >
                            <option value="PENDING">Pending</option>
                            <option value="CONFIRMED">Confirmed</option>
                            <option value="CANCELLED">Cancelled</option>
                          </select>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="text-content-tertiary text-xs">—</span>
                        </td>
                      </tr>
                    ))}

                  {activeTab === 'JOBS' && jobsData.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-content-tertiary">
                        No job applications found.
                      </td>
                    </tr>
                  )}
                  {activeTab === 'INTERNSHIPS' && internshipsData.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-content-tertiary">
                        No internship applications found.
                      </td>
                    </tr>
                  )}
                  {activeTab === 'GENERAL' && generalData.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-content-tertiary">
                        No general applications found.
                      </td>
                    </tr>
                  )}
                  {activeTab === 'WORKSHOPS' && registrations.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-content-tertiary">
                        No workshop registrations found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* PASS -> Offer Letter Email Composition Modal */}
      <OfferLetterEmailModal
        isOpen={offerModal.isOpen}
        onClose={() => setOfferModal({ isOpen: false, app: null })}
        application={offerModal.app}
        initialSubject={offerModal.initialSubject}
        initialBody={offerModal.initialBody}
        alreadySentRecord={
          offerModal.app ? getSentEmailRecord(offerModal.app.id, 'OFFER') : null
        }
        onSuccess={handleOfferSentSuccess}
        onFailure={handleEmailFailureLog}
      />

      {/* REJECTED -> Rejection Email Composition Modal */}
      <RejectionEmailModal
        isOpen={rejectionModal.isOpen}
        onClose={() => setRejectionModal({ isOpen: false, app: null })}
        application={rejectionModal.app}
        initialSubject={rejectionModal.initialSubject}
        initialBody={rejectionModal.initialBody}
        alreadySentRecord={
          rejectionModal.app ? getSentEmailRecord(rejectionModal.app.id, 'REJECTION') : null
        }
        onSuccess={handleRejectionSentSuccess}
        onFailure={handleEmailFailureLog}
      />

      {/* Schedule Interview Modal */}
      <ScheduleInterviewModal
        isOpen={scheduleModal.isOpen}
        onClose={() => setScheduleModal({ isOpen: false, app: null })}
        application={scheduleModal.app}
        onScheduled={handleInterviewScheduled}
      />

      {/* In-App Resume Preview Modal (HTML5 Canvas + PDF.js + Image display - 100% Download-Free) */}
      <ResumePreviewModal
        isOpen={resumeModal.isOpen}
        onClose={() => setResumeModal((prev) => ({ ...prev, isOpen: false }))}
        resumeUrl={resumeModal.url}
        applicantName={resumeModal.applicantName}
        email={resumeModal.email}
        phone={resumeModal.phone}
        opportunity={resumeModal.opportunity}
      />
    </div>
  );
}
