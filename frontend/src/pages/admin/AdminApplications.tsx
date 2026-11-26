/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-floating-promises, @typescript-eslint/no-misused-promises, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/restrict-template-expressions */
import { useState, useEffect } from 'react';
import type { ApplicationData, WorkshopRegistrationData } from '@/features/admin/services/apiService';
import { applicationService } from '@/features/admin/services/apiService';
import { Card } from '@/components/ui';
import { FileText, Eye, CheckCircle, XCircle } from 'lucide-react';

export default function AdminApplications() {
  const [activeTab, setActiveTab] = useState<'JOBS' | 'INTERNSHIPS' | 'GENERAL' | 'WORKSHOPS'>('INTERNSHIPS');
  const [applications, setApplications] = useState<ApplicationData[]>([]);
  const [registrations, setRegistrations] = useState<WorkshopRegistrationData[]>([]);
  const [loading, setLoading] = useState(true);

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

  const handleOpenResume = async (resumeUrl: string) => {
    if (!resumeUrl) {
      alert('No resume attached.');
      return;
    }

    // Direct HTTP/HTTPS or Base64 Data URI
    if (resumeUrl.startsWith('http://') || resumeUrl.startsWith('https://') || resumeUrl.startsWith('data:')) {
      const w = window.open(resumeUrl, '_blank');
      if (!w) {
        const a = document.createElement('a');
        a.href = resumeUrl;
        a.target = '_blank';
        a.download = 'resume';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      return;
    }

    // Relative path in storage
    const fileName = resumeUrl.split('/').pop();
    if (!fileName) return;

    try {
      const { supabase } = await import('@/lib/supabase');
      // 1. Try public-media public URL
      const { data: pubData } = supabase.storage.from('public-media').getPublicUrl(fileName);
      if (pubData?.publicUrl) {
        window.open(pubData.publicUrl, '_blank');
        return;
      }

      // 2. Try application-documents signed URL
      const { data, error } = await supabase.storage.from('application-documents').createSignedUrl(fileName, 120);
      if (error) throw error;
      if (data?.signedUrl) window.open(data.signedUrl, '_blank');
    } catch (err) {
      console.error('Error opening resume:', err);
      alert('Could not open resume attachment.');
    }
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
                          onClick={() => handleOpenResume(app.resumeUrl)} 
                          className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-bold cursor-pointer"
                        >
                          <FileText size={14} /> Resume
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
                          onClick={() => handleOpenResume(app.resumeUrl)} 
                          className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-bold cursor-pointer"
                        >
                          <FileText size={14} /> Resume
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
                          onClick={() => handleOpenResume(app.resumeUrl)} 
                          className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-bold cursor-pointer"
                        >
                          <FileText size={14} /> Resume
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
    </div>
  );
}
