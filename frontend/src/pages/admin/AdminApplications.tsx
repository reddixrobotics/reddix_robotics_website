/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-floating-promises, @typescript-eslint/no-misused-promises, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/restrict-template-expressions */
import { useState, useEffect } from 'react';
import type { ApplicationData, WorkshopRegistrationData } from '@/features/admin/services/apiService';
import { applicationService } from '@/features/admin/services/apiService';
import { Card } from '@/components/ui';
import { FileText, Eye, CheckCircle, XCircle } from 'lucide-react';

interface ResumeModalState {
  isOpen: boolean;
  url: string;
  applicantName: string;
  email: string;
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
    opportunity: ''
  });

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

  const handleUpdateApplicationStatus = async (id: string, status: string) => {
    try {
      await applicationService.updateApplicationStatus(id, status);
      setApplications(applications.map(app => app.id === id ? { ...app, status } : app));
    } catch (error) {
      console.error('Failed to update status', error);
    }
  };

  const handleUpdateRegistrationStatus = async (id: string, status: string) => {
    try {
      await applicationService.updateWorkshopRegistrationStatus(id, status);
      setRegistrations(registrations.map(reg => reg.id === id ? { ...reg, status } : reg));
    } catch (error) {
      console.error('Failed to update status', error);
    }
  };

  // Convert Base64 data URI to Blob URL so iframe renders PDF inline without triggering download
  function dataUriToBlobUrl(dataUri: string): string {
    try {
      const parts = dataUri.split(';base64,');
      if (parts.length === 2) {
        const contentType = parts[0].replace('data:', '') || 'application/pdf';
        const byteCharacters = atob(parts[1]);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: contentType });
        return URL.createObjectURL(blob);
      }
    } catch (err) {
      console.warn('Failed to convert data URI to blob URL:', err);
    }
    return dataUri;
  }

  // Opens the resume directly inside the modal preview
  const handleViewResume = async (app: ApplicationData) => {
    if (!app.resumeUrl) {
      alert('No resume attached.');
      return;
    }

    let finalUrl = app.resumeUrl;

    if (finalUrl.startsWith('data:')) {
      finalUrl = dataUriToBlobUrl(finalUrl);
    } else if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
      const fileName = finalUrl.split('/').pop();
      if (fileName) {
        try {
          const { supabase } = await import('@/lib/supabase');
          const { data: pubData } = supabase.storage.from('public-media').getPublicUrl(fileName);
          if (pubData?.publicUrl) {
            finalUrl = pubData.publicUrl;
          } else {
            const { data: signData } = await supabase.storage.from('application-documents').createSignedUrl(fileName, 300);
            if (signData?.signedUrl) finalUrl = signData.signedUrl;
          }
        } catch (err) {
          console.warn('Failed to resolve storage URL:', err);
        }
      }
    }

    setResumeModal({
      isOpen: true,
      url: finalUrl,
      applicantName: app.name,
      email: app.email,
      opportunity: app.internship?.title || app.job?.title || (app.type === 'GENERAL' ? 'General Application' : 'Application')
    });
  };

  const jobsData = applications.filter(a => a.type === 'JOB');
  const internshipsData = applications.filter(a => a.type === 'INTERNSHIP');
  const generalData = applications.filter(a => a.type === 'GENERAL');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-content">Applications</h1>
          <p className="text-[var(--text-secondary)]">Manage applicants across all your opportunities.</p>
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

      <Card className="bg-surface-card border-border">
        {loading ? (
          <div className="p-8 text-center text-content-secondary">Loading data...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase bg-surface-secondary text-content-secondary">
                <tr>
                  <th className="px-6 py-4 font-medium">Applicant</th>
                  <th className="px-6 py-4 font-medium">Applied For</th>
                  <th className="px-6 py-4 font-medium">Date</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {activeTab === 'JOBS' && jobsData.map(app => (
                  <tr key={app.id} className="hover:bg-surface-secondary transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-content">{app.name}</div>
                      <div className="text-content-tertiary text-xs">{app.email}</div>
                      <div className="text-content-tertiary text-xs">{app.phone}</div>
                    </td>
                    <td className="px-6 py-4 font-medium text-content">{app.job?.title || 'Job Opening'}</td>
                    <td className="px-6 py-4 text-content-secondary">{new Date(app.createdAt).toLocaleDateString()}</td>
                    <td className="px-6 py-4">
                      <select 
                        value={app.status} 
                        onChange={(e) => handleUpdateApplicationStatus(app.id, e.target.value)}
                        className="bg-surface-tertiary border border-border-strong text-content text-xs rounded px-2 py-1 focus:ring-red-500 focus:border-red-500"
                      >
                        <option value="RECEIVED">Received</option>
                        <option value="REVIEWING">Reviewing</option>
                        <option value="INTERVIEWING">Interviewing</option>
                        <option value="ACCEPTED">Accepted</option>
                        <option value="REJECTED">Rejected</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {app.resumeUrl && (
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
                ))}
                
                {activeTab === 'INTERNSHIPS' && internshipsData.map(app => (
                  <tr key={app.id} className="hover:bg-surface-secondary transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-content">{app.name}</div>
                      <div className="text-content-tertiary text-xs">{app.email}</div>
                      <div className="text-content-tertiary text-xs">{app.phone}</div>
                    </td>
                    <td className="px-6 py-4 font-medium text-content">{app.internship?.title || 'Internship Program'}</td>
                    <td className="px-6 py-4 text-content-secondary">{new Date(app.createdAt).toLocaleDateString()}</td>
                    <td className="px-6 py-4">
                      <select 
                        value={app.status} 
                        onChange={(e) => handleUpdateApplicationStatus(app.id, e.target.value)}
                        className="bg-surface-tertiary border border-border-strong text-content text-xs rounded px-2 py-1 focus:ring-red-500 focus:border-red-500"
                      >
                        <option value="RECEIVED">Received</option>
                        <option value="REVIEWING">Reviewing</option>
                        <option value="INTERVIEWING">Interviewing</option>
                        <option value="ACCEPTED">Accepted</option>
                        <option value="REJECTED">Rejected</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {app.resumeUrl && (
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
                ))}

                {activeTab === 'GENERAL' && generalData.map(app => (
                  <tr key={app.id} className="hover:bg-surface-secondary transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-content">{app.name}</div>
                      <div className="text-content-tertiary text-xs">{app.email}</div>
                      <div className="text-content-tertiary text-xs">{app.phone}</div>
                    </td>
                    <td className="px-6 py-4 font-medium text-content">General Application</td>
                    <td className="px-6 py-4 text-content-secondary">{new Date(app.createdAt).toLocaleDateString()}</td>
                    <td className="px-6 py-4">
                      <select 
                        value={app.status} 
                        onChange={(e) => handleUpdateApplicationStatus(app.id, e.target.value)}
                        className="bg-surface-tertiary border border-border-strong text-content text-xs rounded px-2 py-1 focus:ring-red-500 focus:border-red-500"
                      >
                        <option value="RECEIVED">Received</option>
                        <option value="REVIEWING">Reviewing</option>
                        <option value="INTERVIEWING">Interviewing</option>
                        <option value="ACCEPTED">Accepted</option>
                        <option value="REJECTED">Rejected</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {app.resumeUrl && (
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
                ))}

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
                        className="bg-surface-tertiary border border-border-strong text-content text-xs rounded px-2 py-1 focus:ring-red-500 focus:border-red-500"
                      >
                        <option value="PENDING">Pending</option>
                        <option value="CONFIRMED">Confirmed</option>
                        <option value="CANCELLED">Cancelled</option>
                        <option value="ATTENDED">Attended</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 text-right">
                      -
                    </td>
                  </tr>
                ))}

                {/* Empty states */}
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

      {/* In-App Resume Preview Modal (Shows resume directly without downloading) */}
      {resumeModal.isOpen && (
        <div 
          className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setResumeModal(prev => ({ ...prev, isOpen: false }))}
        >
          <div 
            className="bg-[var(--bg-primary)] border border-[var(--border-strong)] rounded-2xl w-full max-w-5xl h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--border-strong)] flex items-center justify-between bg-[var(--surface-secondary)]">
              <div>
                <h3 className="font-bold text-lg text-[var(--text-primary)] flex items-center gap-2">
                  <FileText className="text-[var(--color-brand)]" size={20} />
                  Resume — {resumeModal.applicantName}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {resumeModal.email} • {resumeModal.opportunity}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <a 
                  href={resumeModal.url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-bold rounded-lg bg-[var(--surface-tertiary)] hover:bg-[var(--surface-secondary)] text-[var(--text-primary)] border border-[var(--border-strong)] flex items-center gap-1.5 transition-colors"
                >
                  <Eye size={14} /> Open in New Tab
                </a>
                <button
                  type="button"
                  onClick={() => setResumeModal(prev => ({ ...prev, isOpen: false }))}
                  className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-[var(--surface-tertiary)] transition-colors cursor-pointer"
                  title="Close Preview"
                >
                  <XCircle size={24} />
                </button>
              </div>
            </div>

            {/* Modal Content: Full-view iframe displaying resume directly */}
            <div className="flex-1 w-full bg-[var(--surface-secondary)] p-3 overflow-hidden">
              <iframe
                src={resumeModal.url}
                className="w-full h-full border border-[var(--border-strong)] rounded-xl bg-white shadow-inner"
                title={`Resume - ${resumeModal.applicantName}`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
