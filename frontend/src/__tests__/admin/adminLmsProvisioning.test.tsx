import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminLMS from '@/pages/admin/AdminLMS';

const mockGetSession = vi.fn();
const mockRefreshSession = vi.fn();
const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => mockGetSession(),
      refreshSession: () => mockRefreshSession(),
    },
    rpc: (...args: any[]) => mockRpc(...args),
    from: (...args: any[]) => mockFrom(...args),
  },
}));

function buildSupabaseQueryMock() {
  const query: any = {
    select: vi.fn(() => query),
    eq: vi.fn(() => Promise.resolve({ data: [], error: null })),
    update: vi.fn(() => query),
    insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
    delete: vi.fn(() => query),
    not: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => Promise.resolve({ data: [], error: null })),
    then: (resolve: any) => resolve({ data: [], error: null }),
  };
  return query;
}

describe('AdminLMS Student Provisioning & Welcome Email Flow', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);

    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'test-admin-jwt',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
    });
    mockRefreshSession.mockResolvedValue({ data: { session: null } });
    mockRpc.mockResolvedValue({ data: [], error: null });
    mockFrom.mockImplementation(() => buildSupabaseQueryMock());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes email, provisions student with apikey header, and confirms email delivery', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, userId: 'student-123' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, id: 'email-123' }),
      });

    const { container } = render(<AdminLMS />);
    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: '  Student.Name@Example.COM  ' } });

    const submitBtn = screen.getByRole('button', { name: /Create Account & Assign Batch/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Success! Account created for Batch 2 and email sent to student\.name@example\.com/i)).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [provisionUrl, provisionInit] = fetchMock.mock.calls[0];
    expect(provisionUrl).toContain('/functions/v1/provision-student');
    expect(provisionInit.headers.Authorization).toBe('Bearer test-admin-jwt');
    expect(provisionInit.headers.apikey).toBeDefined();
    expect(JSON.parse(provisionInit.body).email).toBe('student.name@example.com');

    const [mailUrl, mailInit] = fetchMock.mock.calls[1];
    expect(mailUrl).toContain('/functions/v1/send-email');
    expect(JSON.parse(mailInit.body).to).toBe('student.name@example.com');
  });

  it('surfaces provision-student 400 error and does not send email', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: 'Invalid student email address format' }),
    });

    const { container } = render(<AdminLMS />);
    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: 'student@example.com' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Account & Assign Batch/i }));

    await waitFor(() => {
      expect(screen.getByText(/Error: Invalid student email address format/i)).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces send-email failures with manual credentials instead of falsely claiming email sent', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, userId: 'student-123' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({
          success: false,
          error: 'Email service is not configured. Please add RESEND_API_KEY to Supabase Edge Function Secrets.',
        }),
      });

    const { container } = render(<AdminLMS />);
    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: 'student@example.com' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Account & Assign Batch/i }));

    await waitFor(() => {
      expect(screen.getByText(/failed to send email \(Email service is not configured\. Please add RESEND_API_KEY/i)).toBeInTheDocument();
    });
  });
});
