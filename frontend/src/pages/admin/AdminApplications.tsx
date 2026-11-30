/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-floating-promises, @typescript-eslint/no-misused-promises, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/restrict-template-expressions */
import { useState, useEffect } from 'react';
import type { ApplicationData, WorkshopRegistrationData } from '@/features/admin/services/apiService';
import { applicationService } from '@/features/admin/services/apiService';
import { Card } from '@/components/ui';
import { FileText, Eye, CheckCircle, XCircle, MapPin, Calendar, Clock, Video, CheckCircle2, AlertCircle } from 'lucide-react';
import ResumePreviewModal from '@/features/admin/components/ResumePreviewModal';
import ScheduleInterviewModal from '@/features/admin/components/ScheduleInterviewModal';
import { candidateEmailService } from '@/features/admin/services/candidateEmailService';

interface ResumeModalState {
  isOpen: boolean;
  url: string;
  applicantName: string;
  email: string;
  phone?: string;
  opportunity: string;
}

export default function AdminApplications() {
  const [activeTab, setActiveTab] = useState<'INTERNSHIPS' | 'JOBS' | 'GENERAL' | 'WORKSHOPS'>('INTERNSHIPS');
  const [applications, setApplications] = useState<ApplicationData[]>([]);
  const [registrations, setRegistrations] = useState<WorkshopRegistrationData[]>([]);
  const [loading, setLoading] = useState(true);

  // In-app Resume Preview Modal State (Shows resume directly without downloading)
  const [resumeModal, setResumeModal] = useState<ResumeModalState>({
    isOpen: false,
    url: '',
    applicantName: '',
    email: '',
    phone: '',
    opportunity: ''
  });

  // Schedule Interview Modal State
  const [scheduleModal, setScheduleModal] = useState<{
    isOpen: boolean;
    app: ApplicationData | null;
  }>({
    isOpen: false,
    app: null
  });

  // Toast feedback state
  const [toast, setToast] = useState<{ 
    message: string; 
    type: 'success' | 'info' | 'error' | 'warning';
    actionUrl?: string;
    actionLabel?: string;
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'error' | 'warning' = 'success', actionUrl?: string, actionLabel?: string) => {
    setToast({ message, type, actionUrl, actionLabel });
    setTimeout(() => {
      setToast(null);
    }, 7000);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [appsRes, regRes] = await Promise.all([
        applicationService.getAllApplications(),
        applicationService.getAllWorkshopRegistrations()
      ]);
      setApplications(appsRes);
      setRegistrations(regRes);
    } catch (error) {
      console.error('Error fetching applications data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Maps stored status to the 4 user-requested options:
  // Received, Schedule Interview, Pass, Rejected
  const getStatusValue = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'SCHEDULE_INTERVIEW' || s === 'INTERVIEWING' || s === 'INTERVIEW_SCHEDULED') return 'SCHEDULE_INTERVIEW';
    if (s === 'PASSED' || s === 'ACCEPTED' || s === 'OFFERED') return 'PASSED';
    if (s === 'REJECTED') return 'REJECTED';
    return 'RECEIVED';
  };

  // Handles Status Dropdown Selection
  const handleStatusChange = async (app: ApplicationData, newStatus: string) => {
    // 1. If "Schedule Interview" selected -> Open Schedule Modal to collect Date, Time, and Meeting Link
    if (newStatus === 'SCHEDULE_INTERVIEW') {
      setScheduleModal({
        isOpen: true,
        app
      });
      return;
    }

    // 2. If "Pass" selected -> Update status to PASSED and automatically send congratulatory email
    if (newStatus === 'PASSED') {
      const opportunity = app.internship?.title || app.job?.title || (app.type === 'GENERAL' ? 'General Position' : 'Internship');
      try {
        await applicationService.updateApplicationStatus(app.id, 'PASSED');
        setApplications(prev => prev.map(a => a.id === app.id ? { ...a, status: 'PASSED' } : a));
        showToast(`Candidate marked as Pass. Sending congratulations email to ${app.email}...`, 'info');

        // Automatically send email to candidate
        const emailRes = await candidateEmailService.sendPassNotification({
          applicantName: app.name,
          email: app.email,
          opportunity
        });

        if (emailRes.isMock) {
          showToast(`Candidate marked as Pass! Server key (RESEND_API_KEY) not active on Supabase.`, 'warning', emailRes.gmailUrl, 'Send via Gmail');
        } else if (emailRes.success) {
          showToast(`Passed! Selection email sent to ${app.email}.`, 'success');
        } else {
          showToast(`Status updated to Pass.`, 'info', emailRes.gmailUrl, 'Send via Gmail');
        }
      } catch (err: any) {
        console.error('Failed to update status to Pass:', err);
        showToast(`Failed to update status: ${err.message}`, 'error');
      }
      return;
    }

    // 3. If "Rejected" selected -> Update status to REJECTED
    if (newStatus === 'REJECTED') {
      try {
        await applicationService.updateApplicationStatus(app.id, 'REJECTED');
        setApplications(prev => prev.map(a => a.id === app.id ? { ...a, status: 'REJECTED' } : a));
        showToast(`Application for ${app.name} marked as Rejected.`, 'info');
      } catch (err: any) {
        console.error('Failed to update status to Rejected:', err);
        showToast(`Failed: ${err.message}`, 'error');
      }
      return;
    }

    // 4. Default: "Received"
    try {
      await applicationService.updateApplicationStatus(app.id, 'RECEIVED');
      setApplications(prev => prev.map(a => a.id === app.id ? { ...a, status: 'RECEIVED' } : a));
      showToast(`Status updated to Received.`, 'info');
    } catch (err: any) {
      console.error('Failed to update status:', err);
      showToast(`Failed: ${err.message}`, 'error');
    }
  };

  // Called when Interview Schedule Modal is submitted
  const handleInterviewScheduled = async (
    appId: string, 
    data: { date: string; time: string; meetingLink: string; notes?: string }
  ) => {
    await applicationService.updateApplicationStatus(appId, 'SCHEDULE_INTERVIEW', {
      interviewDate: data.date,
      interviewTime: data.time,
      meetingLink: data.meetingLink,
      notes: data.notes
    });

    setApplications(prev => prev.map(a => {
      if (a.id === appId) {
        return {
          ...a,
          status: 'SCHEDULE_INTERVIEW',
          interviewDate: data.date,
          interviewTime: data.time,
          meetingLink: data.meetingLink
        };
      }
      return a;
    }));

    showToast(`Interview scheduled & email invitation sent!`, 'success');
  };

  const handleUpdateRegistrationStatus = async (id: string, status: string) => {
    try {
      await applicationService.updateWorkshopRegistrationStatus(id, status);
      setRegistrations(registrations.map(reg => reg.id === id ? { ...reg, status } : reg));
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

    // If it's a storage relative path or file name (neither http nor data URI nor offline)
    if (!finalUrl.startsWith('data:') && !finalUrl.startsWith('http://') && !finalUrl.startsWith('https://') && !finalUrl.startsWith('attached_offline:')) {
      const cleanPath = finalUrl.replace(/^\/+/, '');
      try {
        const { supabase } = await import('@/lib/supabase');
        const { data: pubData } = supabase.storage.from('public-media').getPublicUrl(cleanPath);
        if (pubData?.publicUrl) {
          finalUrl = pubData.publicUrl;
        } else {
          const { data: signData } = await supabase.storage.from('application-documents').createSignedUrl(cleanPath, 3600);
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
      opportunity: app.internship?.title || app.job?.title || (app.type === 'GENERAL' ? 'General Application' : 'Application')
    });
  };

  const jobsData = applications.filter(a => a.type === 'JOB');
  const internshipsData = applications.filter(a => a.type === 'INTERNSHIP');
  const generalData = applications.filter(a => a.type === 'GENERAL');

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-4 right-4 z-[999999] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-bold border animate-in slide-in-from-top-2 ${
          toast.type === 'success' 
            ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200' 
            : toast.type === 'error'
            ? 'bg-red-950/90 border-red-500/50 text-red-200'
            : toast.type === 'warning'
            ? 'bg-amber-950/90 border-amber-500/50 text-amber-200'
            : 'bg-blue-950/90 border-blue-500/50 text-blue-200'
        }`}>
          {toast.type === 'success' && <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />}
          {toast.type === 'error' && <AlertCircle size={16} className="text-red-400 shrink-0" />}
          {toast.type === 'warning' && <AlertCircle size={16} className="text-amber-400 shrink-0" />}
          {toast.type === 'info' && <CheckCircle size={16} className="text-blue-400 shrink-0" />}
          <span>{toast.message}</span>
          {toast.actionUrl && (
            <a
              href={toast.actionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-2 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1 shadow-md transition-all cursor-pointer whitespace-nowrap"
            >
              <FileText size={12} /> {toast.actionLabel || 'Open in Gmail'} &rarr;
            </a>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-content">Applications</h1>
          <p className="text-[var(--text-secondary)]">Manage applicants, candidate locations, and automated interview scheduling.</p>
        </div>
      </div>

      <div className="flex border-b border-border flex-wrap">
        <button
          onClick={() => { setActiveTab('INTERNSHIPS'); }}
          className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${activeTab === 'INTERNSHIPS' ? 'border-red-500 text-content' : 'border-transparent text-content-secondary hover:text-content'}`}
        >
          Internships ({internshipsData.length})
        </button>
        <button
          onClick={() => { setActiveTab('JOBS'); }}
          className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${activeTab === 'JOBS' ? 'border-red-500 text-content' : 'border-transparent text-content-secondary hover:text-content'}`}
        >
          Jobs ({jobsData.length})
        </button>
        <button
          onClick={() => { setActiveTab('GENERAL'); }}
          className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${activeTab === 'GENERAL' ? 'border-red-500 text-content' : 'border-transparent text-content-secondary hover:text-content'}`}
        >
          General ({generalData.length})
        </button>
        <button
          onClick={() => { setActiveTab('WORKSHOPS'); }}
          className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${activeTab === 'WORKSHOPS' ? 'border-red-500 text-content' : 'border-transparent text-content-secondary hover:text-content'}`}
        >
          Workshops ({registrations.length})
        </button>
      </div>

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
                {/* 1. JOBS APPLICATIONS */}
                {activeTab === 'JOBS' && jobsData.map(app => {
                  const locationDisplay = app.location || app.job?.location || 'Hyderabad, Telangana';
                  const currentStatus = getStatusValue(app.status);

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
                        <div className="font-medium text-content">{app.job?.title || 'Job Opening'}</div>
                        {app.job?.location && (
                          <div className="text-content-tertiary text-xs flex items-center gap-1 mt-0.5">
                            <MapPin size={11} className="text-[var(--text-muted)] shrink-0" />
                            <span>{app.job.location}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-content-secondary">
                        <div>{new Date(app.createdAt).toLocaleDateString()}</div>
                        {app.interviewDate && (
                          <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1 mt-1">
                            <Calendar size={11} /> {app.interviewDate} {app.interviewTime && `• ${app.interviewTime}`}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <select 
                          value={currentStatus} 
                          onChange={(e) => handleStatusChange(app, e.target.value)}
                          className={`border text-xs font-bold rounded-lg px-2.5 py-1.5 focus:ring-red-500 focus:border-red-500 cursor-pointer ${
                            currentStatus === 'PASSED'
                              ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300'
                              : currentStatus === 'SCHEDULE_INTERVIEW'
                              ? 'bg-amber-950/50 border-amber-500/50 text-amber-300'
                              : currentStatus === 'REJECTED'
                              ? 'bg-red-950/50 border-red-500/50 text-red-300'
                              : 'bg-surface-tertiary border-border-strong text-content'
                          }`}
                        >
                          <option value="RECEIVED">Received</option>
                          <option value="SCHEDULE_INTERVIEW">Schedule Interview</option>
                          <option value="PASSED">Pass</option>
                          <option value="REJECTED">Rejected</option>
                        </select>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {(app.resumeUrl || (app as any).resume_url) && (
                          <button 
                            type="button"
                            onClick={() => handleViewResume(app)} 
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--surface-tertiary)] hover:bg-[var(--color-brand)] text-blue-400 hover:text-white transition-all text-xs font-bold cursor-pointer"
                          >
                            <Eye size={14} /> View Resume
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                
                {/* 2. INTERNSHIPS APPLICATIONS */}
                {activeTab === 'INTERNSHIPS' && internshipsData.map(app => {
                  const locationDisplay = app.location || app.internship?.location || 'Hyderabad, Telangana';
                  const currentStatus = getStatusValue(app.status);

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
                        <div className="font-medium text-content">{app.internship?.title || 'Internship Program'}</div>
                        {app.internship?.location && (
                          <div className="text-content-tertiary text-xs flex items-center gap-1 mt-0.5">
                            <MapPin size={11} className="text-[var(--text-muted)] shrink-0" />
                            <span>{app.internship.location}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-content-secondary">
                        <div>{new Date(app.createdAt).toLocaleDateString()}</div>
                        {app.interviewDate && (
                          <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1 mt-1">
                            <Calendar size={11} /> {app.interviewDate} {app.interviewTime && `• ${app.interviewTime}`}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <select 
                          value={currentStatus} 
                          onChange={(e) => handleStatusChange(app, e.target.value)}
                          className={`border text-xs font-bold rounded-lg px-2.5 py-1.5 focus:ring-red-500 focus:border-red-500 cursor-pointer ${
                            currentStatus === 'PASSED'
                              ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300'
                              : currentStatus === 'SCHEDULE_INTERVIEW'
                              ? 'bg-amber-950/50 border-amber-500/50 text-amber-300'
                              : currentStatus === 'REJECTED'
                              ? 'bg-red-950/50 border-red-500/50 text-red-300'
                              : 'bg-surface-tertiary border-border-strong text-content'
                          }`}
                        >
                          <option value="RECEIVED">Received</option>
                          <option value="SCHEDULE_INTERVIEW">Schedule Interview</option>
                          <option value="PASSED">Pass</option>
                          <option value="REJECTED">Rejected</option>
                        </select>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {(app.resumeUrl || (app as any).resume_url) && (
                          <button 
                            type="button"
                            onClick={() => handleViewResume(app)} 
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--surface-tertiary)] hover:bg-[var(--color-brand)] text-blue-400 hover:text-white transition-all text-xs font-bold cursor-pointer"
                          >
                            <Eye size={14} /> View Resume
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {/* 3. GENERAL APPLICATIONS */}
                {activeTab === 'GENERAL' && generalData.map(app => {
                  const locationDisplay = app.location || 'Hyderabad, Telangana';
                  const currentStatus = getStatusValue(app.status);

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
                        <div className="font-medium text-content">General Application</div>
                        <div className="text-content-tertiary text-xs flex items-center gap-1 mt-0.5">
                          <MapPin size={11} className="text-[var(--text-muted)] shrink-0" />
                          <span>Hyderabad, Telangana</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-content-secondary">
                        <div>{new Date(app.createdAt).toLocaleDateString()}</div>
                        {app.interviewDate && (
                          <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1 mt-1">
                            <Calendar size={11} /> {app.interviewDate} {app.interviewTime && `• ${app.interviewTime}`}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <select 
                          value={currentStatus} 
                          onChange={(e) => handleStatusChange(app, e.target.value)}
                          className={`border text-xs font-bold rounded-lg px-2.5 py-1.5 focus:ring-red-500 focus:border-red-500 cursor-pointer ${
                            currentStatus === 'PASSED'
                              ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300'
                              : currentStatus === 'SCHEDULE_INTERVIEW'
                              ? 'bg-amber-950/50 border-amber-500/50 text-amber-300'
                              : currentStatus === 'REJECTED'
                              ? 'bg-red-950/50 border-red-500/50 text-red-300'
                              : 'bg-surface-tertiary border-border-strong text-content'
                          }`}
                        >
                          <option value="RECEIVED">Received</option>
                          <option value="SCHEDULE_INTERVIEW">Schedule Interview</option>
                          <option value="PASSED">Pass</option>
                          <option value="REJECTED">Rejected</option>
                        </select>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {(app.resumeUrl || (app as any).resume_url) && (
                          <button 
                            type="button"
                            onClick={() => handleViewResume(app)} 
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--surface-tertiary)] hover:bg-[var(--color-brand)] text-blue-400 hover:text-white transition-all text-xs font-bold cursor-pointer"
                          >
                            <Eye size={14} /> View Resume
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {/* 4. WORKSHOP REGISTRATIONS */}
                {activeTab === 'WORKSHOPS' && registrations.map(reg => (
                  <tr key={reg.id} className="hover:bg-surface-secondary transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-content">{reg.name}</div>
                      <div className="text-content-tertiary text-xs">{reg.email}</div>
                      <div className="text-content-tertiary text-xs">{reg.phone}</div>
                    </td>
                    <td className="px-6 py-4 font-medium text-content">{reg.workshop?.title || 'Workshop'}</td>
                    <td className="px-6 py-4 text-content-secondary">{new Date(reg.createdAt).toLocaleDateString()}</td>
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
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-content-tertiary">No job applications found.</td></tr>
                )}
                {activeTab === 'INTERNSHIPS' && internshipsData.length === 0 && (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-content-tertiary">No internship applications found.</td></tr>
                )}
                {activeTab === 'GENERAL' && generalData.length === 0 && (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-content-tertiary">No general applications found.</td></tr>
                )}
                {activeTab === 'WORKSHOPS' && registrations.length === 0 && (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-content-tertiary">No workshop registrations found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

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
        onClose={() => setResumeModal(prev => ({ ...prev, isOpen: false }))}
        resumeUrl={resumeModal.url}
        applicantName={resumeModal.applicantName}
        email={resumeModal.email}
        phone={resumeModal.phone}
        opportunity={resumeModal.opportunity}
      />
    </div>
  );
}
