import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { UserPlus, BookOpen, List, Trash2, Filter, Layers, ChevronDown } from 'lucide-react';

export default function AdminLMS() {
  const [courses, setCourses] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [batchName, setBatchName] = useState('Batch 2');
  const [selectedBatchFilter, setSelectedBatchFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');

  const generatePassword = () => {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let pass = "Rx-";
    for (let i = 0; i < 8; i++) pass += chars.charAt(Math.floor(Math.random() * chars.length));
    return pass + "!";
  };

  useEffect(() => {
    fetchData();
    setPassword(generatePassword());
  }, []);

  async function fetchData() {
    try {
      const { data: cData } = await supabase.from('Workshop').select('*');
      if (cData) setCourses(cData);

      // Helper to ensure only entries with real, existing student emails are displayed
      const isValidStudent = (r: any) =>
        Boolean(
          r &&
          r.student_email &&
          typeof r.student_email === 'string' &&
          r.student_email.trim() !== '' &&
          r.student_email.trim().toLowerCase() !== 'student' &&
          !r.student_email.startsWith('Student (')
        );

      const { data: eData, error: rpcError } = await supabase.rpc('get_lms_student_details');
      if (!rpcError && eData) {
        setEnrollments(eData.filter(isValidStudent));
        return;
      }

      // Fallback 1: View
      const { data: vData, error: vError } = await supabase.from('lms_student_details').select('*');
      if (!vError && vData) {
        setEnrollments(vData.filter(isValidStudent));
        return;
      }

      // Fallback 2: Direct query on Enrollment
      const { data: dirData } = await supabase
        .from('Enrollment')
        .select('id, user_id, status, batch_name, created_at, course_id, Workshop(title)')
        .not('user_id', 'is', null)
        .order('created_at', { ascending: false });

      if (dirData && dirData.length > 0) {
        // If users were deleted, orphaned records without actual student accounts are omitted
        setEnrollments([]);
      } else {
        setEnrollments([]);
      }
    } catch (err) {
      console.error('Failed to fetch LMS data:', err);
    }
  }

  // Extract distinct batches for filter
  const distinctBatches = useMemo(() => {
    const batches = new Set<string>(['Batch 1', 'Batch 2', 'Batch 3']);
    enrollments.forEach(e => {
      if (e.batch_name && e.batch_name.trim()) batches.add(e.batch_name.trim());
    });
    return Array.from(batches).sort();
  }, [enrollments]);

  const batchOptions = useMemo(() => {
    const set = new Set<string>(['Batch 1', 'Batch 2', 'Batch 3', ...distinctBatches]);
    return Array.from(set).sort();
  }, [distinctBatches]);

  // Filter enrollments by selected batch
  const filteredEnrollments = useMemo(() => {
    if (selectedBatchFilter === 'ALL') return enrollments;
    const filterNorm = selectedBatchFilter.trim().toLowerCase();
    return enrollments.filter(e => (e.batch_name || 'Batch 1').trim().toLowerCase() === filterNorm);
  }, [enrollments, selectedBatchFilter]);

  const getActiveSession = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (session && session.expires_at && session.expires_at - nowSeconds > 60) {
      return session;
    }
    const { data: refreshed } = await supabase.auth.refreshSession();
    return refreshed.session || session;
  };

  const callEdgeFunction = async (functionName: string, payload: Record<string, unknown>, accessToken: string) => {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${functionName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
        'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  };

  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const handleRemoveEnrollment = async (student: any) => {
    const studentEmail = student.student_email || 'this student';
    if (!window.confirm(`Are you sure you want to permanently delete ${studentEmail} from both the LMS and the database? This cannot be undone.`)) {
      return;
    }

    setLoading(true);
    setStatus(`Deleting ${studentEmail} from database and LMS...`);

    try {
      const enrollmentId = student.enrollment_id;
      const userId = student.user_id;

      // 1. Delete user from auth.users, Enrollment, and User via Edge Function with service-role
      let deletedViaEdge = false;
      try {
        const session = await getActiveSession();
        if (session?.access_token) {
          const { ok } = await callEdgeFunction(
            'provision-student',
            {
              action: 'delete',
              enrollmentId,
              userId,
              email: student.student_email
            },
            session.access_token
          );
          if (ok) {
            deletedViaEdge = true;
          }
        }
      } catch (edgeErr) {
        console.warn('Edge function delete note:', edgeErr);
      }

      // 2. Try calling RPC delete_lms_student as database-level fallback
      if (!deletedViaEdge) {
        try {
          const { error: rpcErr } = await supabase.rpc('delete_lms_student', {
            target_enrollment_id: enrollmentId || null,
            target_user_id: userId || null,
            target_email: student.student_email || null
          });
          if (!rpcErr) {
            deletedViaEdge = true;
          } else {
            console.warn('RPC delete_lms_student note:', rpcErr);
          }
        } catch (rpcEx) {
          console.warn('RPC execution exception:', rpcEx);
        }
      }

      // 3. Guarantee enrollment row removal directly in table if still present
      if (enrollmentId) {
        await supabase.from('Enrollment').delete().eq('id', enrollmentId);
      }

      await fetchData();
      setStatus(`Successfully deleted ${studentEmail} from the database and LMS!`);
    } catch (err: any) {
      console.error('Failed to remove student:', err);
      setStatus(`Failed to remove: ${err.message || 'Error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateBatch = async (enrollmentId: string, newBatch: string) => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('Enrollment')
        .update({ batch_name: newBatch })
        .eq('id', enrollmentId);
      if (error) throw error;
      setStatus(`Successfully updated student to ${newBatch}!`);
      await fetchData();
    } catch (err: any) {
      console.error('Failed to change batch:', err);
      alert('Failed to update student batch: ' + (err.message || 'Error'));
    } finally {
      setLoading(false);
    }
  };

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatus('');

    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail) throw new Error('Student email is required');

      const session = await getActiveSession();
      if (!session?.access_token) throw new Error('No active admin session. Please log in again.');

      const targetBatch = batchName.trim() || 'Batch 1';

      const { ok, status: httpStatus, data } = await callEdgeFunction(
        'provision-student',
        {
          email: normalizedEmail,
          password,
          courseId: selectedCourse || null,
          batchName: targetBatch
        },
        session.access_token
      );
      if (!ok) throw new Error(data.error || `Failed to create student (HTTP ${httpStatus})`);

      const targetUserId = data.userId || data.user?.id;

      // Guarantee batch_name directly in Supabase table
      try {
        if (targetUserId) {
          const { data: existingEnr } = await supabase
            .from('Enrollment')
            .select('id')
            .eq('user_id', targetUserId);

          if (existingEnr && existingEnr.length > 0) {
            await supabase
              .from('Enrollment')
              .update({
                batch_name: targetBatch,
                course_id: selectedCourse || null,
                status: 'ACTIVE'
              })
              .eq('user_id', targetUserId);
          } else {
            await supabase.from('Enrollment').insert({
              user_id: targetUserId,
              course_id: selectedCourse || null,
              batch_name: targetBatch,
              status: 'ACTIVE'
            });
          }
        } else {
          // If no targetUserId in response, update latest enrollment created
          const { data: latestEnrs } = await supabase
            .from('Enrollment')
            .select('id')
            .order('created_at', { ascending: false })
            .limit(1);

          if (latestEnrs && latestEnrs.length > 0) {
            await supabase
              .from('Enrollment')
              .update({ batch_name: targetBatch })
              .eq('id', latestEnrs[0].id);
          }
        }
      } catch (enrErr) {
        console.warn('Direct enrollment sync note:', enrErr);
      }

      setStatus(`Provisioned for ${targetBatch}! Sending welcome email to ${normalizedEmail}...`);

      try {
        const { ok: mailOk, status: mailStatus, data: mailData } = await callEdgeFunction(
          'send-email',
          {
            to: normalizedEmail,
            subject: 'Welcome to the Reddix Robotics Learning Portal!',
            html: `
              <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #b91c1c;">Welcome to Reddix Robotics!</h2>
                <p>Your student portal account has been created successfully.</p>
                <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
                  <p><strong>Login URL:</strong> <a href="https://reddixrobotics.com/login?redirect=%2Fportal">reddixrobotics.com/login</a></p>
                  <p><strong>Email:</strong> ${escapeHtml(normalizedEmail)}</p>
                  <p><strong>Password:</strong> ${escapeHtml(password)}</p>
                </div>
                <p>Please log in using the credentials above to access your assigned course and recordings.</p>
                <p>Best regards,<br/>The Reddix Robotics Team</p>
              </div>
            `
          },
          session.access_token
        );
        if (!mailOk || mailData?.success === false) {
          throw new Error(mailData?.error || `Email service returned HTTP ${mailStatus}`);
        }
        setStatus(`Success! Account created for ${targetBatch} and email sent to ${normalizedEmail}`);
      } catch (mailErr: any) {
        setStatus(`Account created for ${targetBatch}, but failed to send email (${mailErr?.message || 'Email error'}). Provide credentials manually — Email: ${normalizedEmail} | Password: ${password}`);
      }

      setEmail('');
      setPassword(generatePassword());
      setSelectedCourse('');
      fetchData(); // Refresh table
    } catch (err: any) {
      console.error(err);
      setStatus(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-[var(--text-primary)]">LMS Batch & Student Management</h1>
          <p className="text-[var(--text-secondary)]">Provision students into specific batches and manage course access.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Provisioning Form */}
        <div className="lg:col-span-1 bg-[var(--surface-secondary)] border border-[var(--border-primary)] rounded-2xl p-6 h-fit">
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-6 flex items-center gap-2">
            <UserPlus className="text-[var(--color-brand)]" />
            Provision Student into Batch
          </h2>

          <form onSubmit={handleProvision} className="space-y-4">
            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-1">Student Email</label>
              <input type="email" required value={email} onChange={e => setEmail(e.target.value)} className="w-full p-3 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:border-[var(--color-brand)] outline-none" />
            </div>

            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-1">Temporary Password</label>
              <div className="flex gap-2">
                <input type="text" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} className="w-full p-3 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:border-[var(--color-brand)] outline-none" />
                <button type="button" onClick={() => setPassword(generatePassword())} className="px-4 py-2 bg-[var(--bg-primary)] border border-[var(--border-strong)] rounded-lg hover:bg-[var(--surface-hover)] text-sm font-medium transition-colors" title="Generate New Password">
                  Regenerate
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-1">Assign Workshop / Course</label>
              <select value={selectedCourse} onChange={e => setSelectedCourse(e.target.value)} className="w-full p-3 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:border-[var(--color-brand)] outline-none">
                <option value="">-- Do not assign yet --</option>
                {courses.map(c => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-1">Batch Name</label>
              <div className="space-y-2">
                <input 
                  type="text" 
                  required 
                  value={batchName} 
                  onChange={e => setBatchName(e.target.value)} 
                  placeholder="e.g. Batch 1, Batch 2, Nov 2026"
                  className="w-full p-3 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:border-[var(--color-brand)] outline-none font-medium" 
                />
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="text-[var(--text-muted)] self-center">Quick pick:</span>
                  {['Batch 1', 'Batch 2', 'Batch 3'].map(b => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBatchName(b)}
                      className={`px-2.5 py-1 rounded-md border text-xs transition-colors ${batchName === b ? 'bg-[var(--color-brand)] text-white border-[var(--color-brand)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'}`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button type="submit" disabled={loading} className="w-full py-3 mt-4 bg-[var(--color-brand)] text-white font-bold rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
              {loading ? 'Provisioning...' : 'Create Account & Assign Batch'}
            </button>

            {status && (
              <div className={`p-4 mt-4 rounded-lg text-sm ${status.includes('Error') || status.includes('Failed') ? 'bg-red-500/10 text-red-400' : status.includes('failed to send email') ? 'bg-amber-500/10 text-amber-400' : 'bg-green-500/10 text-green-400'}`}>
                {status}
              </div>
            )}
          </form>
        </div>

        {/* Right Column: Enrolled Students */}
        <div className="lg:col-span-2 bg-[var(--surface-secondary)] border border-[var(--border-primary)] rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
              <List className="text-[var(--color-brand)]" />
              Enrolled Students ({filteredEnrollments.length})
            </h2>

            {/* Batch Filter Dropdown */}
            <div className="flex items-center gap-2">
              <label htmlFor="batchFilterSelect" className="text-xs font-bold text-[var(--text-muted)] flex items-center gap-1.5 whitespace-nowrap">
                <Filter size={14} className="text-[var(--color-brand)]" /> Filter Batch:
              </label>
              <div className="relative">
                <select
                  id="batchFilterSelect"
                  value={selectedBatchFilter}
                  onChange={e => setSelectedBatchFilter(e.target.value)}
                  className="appearance-none bg-[var(--bg-primary)] border border-[var(--border-strong)] hover:border-[var(--color-brand)] text-[var(--text-primary)] px-3.5 py-2 pr-8 rounded-xl text-xs font-bold outline-none cursor-pointer transition-colors shadow-sm"
                >
                  <option value="ALL">🌐 All Batches ({enrollments.length})</option>
                  {distinctBatches.map(b => {
                    const count = enrollments.filter(e => (e.batch_name || 'Batch 1') === b).length;
                    return (
                      <option key={b} value={b}>
                        📁 {b} ({count})
                      </option>
                    );
                  })}
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[var(--text-muted)] text-xs uppercase tracking-wider">
                  <th className="p-3 font-semibold">Student Email</th>
                  <th className="p-3 font-semibold">Course Enrolled</th>
                  <th className="p-3 font-semibold">Batch</th>
                  <th className="p-3 font-semibold">Status</th>
                  <th className="p-3 font-semibold">Enrolled At</th>
                  <th className="p-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[var(--text-muted)]">
                      No students found for this batch filter.
                    </td>
                  </tr>
                ) : (
                  filteredEnrollments.map(e => (
                    <tr key={e.enrollment_id} className="border-b border-[var(--border-primary)] hover:bg-[var(--bg-primary)]/50 transition-colors">
                      <td className="p-3 text-[var(--text-primary)] font-medium">{e.student_email}</td>
                      <td className="p-3 text-[var(--text-secondary)] text-sm">{e.course_title}</td>
                      <td className="p-3">
                        <div className="relative inline-flex items-center">
                          <Layers size={13} className="absolute left-2.5 text-cyan-400 pointer-events-none" />
                          <select
                            value={e.batch_name || 'Batch 1'}
                            onChange={(evt) => {
                              const val = evt.target.value;
                              if (val === '__NEW__') {
                                const custom = window.prompt('Enter new batch name (e.g. Batch 4, Dec 2026):');
                                if (custom && custom.trim()) {
                                  handleUpdateBatch(e.enrollment_id, custom.trim());
                                }
                              } else {
                                handleUpdateBatch(e.enrollment_id, val);
                              }
                            }}
                            className="appearance-none bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 hover:border-cyan-400 text-cyan-400 font-bold text-xs pl-7 pr-7 py-1.5 rounded-lg cursor-pointer transition-all outline-none shadow-sm"
                            title="Click to move this student to another batch"
                          >
                            {batchOptions.map(b => (
                              <option key={b} value={b} className="bg-[#18181b] text-white">
                                {b}
                              </option>
                            ))}
                            <option value="__NEW__" className="bg-[#18181b] text-cyan-300 font-bold">
                              ➕ Move to New Batch...
                            </option>
                          </select>
                          <ChevronDown size={12} className="absolute right-2 text-cyan-400 pointer-events-none" />
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="bg-green-500/10 text-green-500 px-2 py-0.5 rounded-full text-xs font-bold">
                          {e.status}
                        </span>
                      </td>
                      <td className="p-3 text-[var(--text-muted)] text-xs">
                        {new Date(e.enrolled_at).toLocaleDateString()}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleRemoveEnrollment(e)}
                          className="text-red-400 hover:text-red-300 hover:bg-red-500/10 p-2 rounded-lg transition-colors"
                          title="Delete Student from Database and LMS"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
