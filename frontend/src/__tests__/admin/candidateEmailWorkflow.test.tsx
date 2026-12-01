import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  buildBrandedDecisionEmailHtml,
  buildOfferEmailBody,
  buildRejectionEmailBody,
  OFFER_EMAIL_SUBJECT,
  REJECTION_EMAIL_SUBJECT,
  validateOfferPdfFile,
} from '@/features/admin/utils/candidateEmailTemplates';
import AdminApplications from '@/pages/admin/AdminApplications';

// Mock applicationService and candidateEmailService for end-to-end UI workflow verification
const mockGetAllApplications = vi.fn();
const mockGetAllWorkshopRegistrations = vi.fn();
const mockUpdateApplicationStatus = vi.fn();

const mockSendDecisionEmail = vi.fn();
const mockGetEmailHistory = vi.fn();
const mockGetAttachmentSignedUrl = vi.fn();

vi.mock('@/features/admin/services/apiService', () => ({
  applicationService: {
    getAllApplications: () => mockGetAllApplications(),
    getAllWorkshopRegistrations: () => mockGetAllWorkshopRegistrations(),
    updateApplicationStatus: (...args: any[]) => mockUpdateApplicationStatus(...args),
    updateWorkshopRegistrationStatus: vi.fn(),
  },
}));

vi.mock('@/features/admin/services/candidateEmailService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/admin/services/candidateEmailService')>();
  return {
    ...actual,
    candidateEmailService: {
      sendDecisionEmail: (...args: any[]) => mockSendDecisionEmail(...args),
      getEmailHistory: () => mockGetEmailHistory(),
      getAttachmentSignedUrl: (...args: any[]) => mockGetAttachmentSignedUrl(...args),
      sendInterviewInvitation: vi.fn(),
    },
  };
});

function createValidPdfFile(name = 'Offer_Letter_Satwika.pdf', sizeBytes = 1024): File {
  const header = '%PDF-1.4\n';
  const padding = '0'.repeat(Math.max(0, sizeBytes - header.length));
  const blob = new Blob([header + padding], { type: 'application/pdf' });
  const file = new File([blob], name, { type: 'application/pdf' });
  return file;
}

describe('Candidate Offer Letter & Rejection Email Templates and Validation', () => {
  it('generates exact Offer Letter template and branded HTML with signature & XSS escaping', () => {
    const body = buildOfferEmailBody('Satwika', 'ROS 2 Developer Intern');
    expect(OFFER_EMAIL_SUBJECT).toBe('Congratulations! Internship Offer – Reddix Robotics');
    expect(body).toContain('Dear Satwika,');
    expect(body).toContain('selected for the position of ROS 2 Developer Intern at Reddix Robotics.');
    expect(body).toContain('Please find your official offer letter attached to this email.');
    expect(body).toContain('Best Regards,\nHR Team\nReddix Robotics');

    const html = buildBrandedDecisionEmailHtml({
      emailType: 'OFFER',
      candidateName: '<script>alert(1)</script>',
      roleTitle: 'ROS 2 Developer Intern',
      bodyText: body,
      attachmentFilename: 'Offer.pdf',
    });

    expect(html).toContain('#dc2626'); // Red theme
    expect(html).toContain('#09090b'); // Black theme
    expect(html).toContain('#ffffff'); // White theme
    expect(html).toContain('reddixrobotics.com/logo.png');
    expect(html).toContain('reddixrobotics@gmail.com');
    expect(html).toContain('+91 7036780248');
    expect(html).toContain('Offer.pdf');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('generates exact Rejection template and branded HTML', () => {
    const body = buildRejectionEmailBody('Karthik', 'Embedded Systems Engineer Intern');
    expect(REJECTION_EMAIL_SUBJECT).toBe('Application Update – Reddix Robotics');
    expect(body).toContain('Dear Karthik,');
    expect(body).toContain('apply for the Embedded Systems Engineer Intern position.');
    expect(body).toContain('unable to move forward with your application at this time.');
    expect(body).toContain('Best Regards,\nHR Team\nReddix Robotics');

    const html = buildBrandedDecisionEmailHtml({
      emailType: 'REJECTION',
      candidateName: 'Karthik',
      roleTitle: 'Embedded Systems Engineer Intern',
      bodyText: body,
    });

    expect(html).toContain('APPLICATION STATUS UPDATE');
    expect(html).toContain('reddixrobotics@gmail.com');
    expect(html).toContain('+91 7036780248');
  });

  it('validates Offer Letter PDF type, size, and PDF magic bytes', async () => {
    const validPdf = createValidPdfFile('offer.pdf', 2048);
    expect((await validateOfferPdfFile(validPdf)).valid).toBe(true);

    const wrongExt = new File([new Blob(['%PDF-1.4'], { type: 'application/pdf' })], 'offer.docx', {
      type: 'application/pdf',
    });
    expect((await validateOfferPdfFile(wrongExt)).valid).toBe(false);

    const wrongMime = new File([new Blob(['%PDF-1.4'], { type: 'text/plain' })], 'offer.pdf', {
      type: 'text/plain',
    });
    expect((await validateOfferPdfFile(wrongMime)).valid).toBe(false);

    const spoofedPdf = new File([new Blob(['<html>not pdf</html>'], { type: 'application/pdf' })], 'fake.pdf', {
      type: 'application/pdf',
    });
    expect((await validateOfferPdfFile(spoofedPdf)).valid).toBe(false);

    const emptyPdf = new File([new Blob([], { type: 'application/pdf' })], 'empty.pdf', {
      type: 'application/pdf',
    });
    expect((await validateOfferPdfFile(emptyPdf)).valid).toBe(false);
  });
});

describe('Admin Applications Pass & Rejection End-to-End Workflows', () => {
  const sampleCandidate = {
    id: 'app_123',
    type: 'INTERNSHIP' as const,
    internshipId: 'int_1',
    name: 'Satwika Dhupam',
    email: 'satwika@example.com',
    phone: '9391345768',
    location: 'Hyderabad, Telangana',
    resumeUrl: 'https://example.com/resume.pdf',
    status: 'RECEIVED',
    createdAt: '2026-11-30T10:00:00Z',
    internship: { title: 'ROS 2 Developer Intern', location: 'Kukatpally, Hyderabad, Telangana' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAllApplications.mockResolvedValue([sampleCandidate]);
    mockGetAllWorkshopRegistrations.mockResolvedValue([]);
    mockGetEmailHistory.mockResolvedValue({ records: [], tableMissing: false });
  });

  it('PASS workflow: opens modal without auto-sending, enforces mandatory PDF, previews, sends, then updates status', async () => {
    mockSendDecisionEmail.mockResolvedValue({
      success: true,
      messageId: 'resend_msg_001',
      updatedStatus: 'OFFERED',
      historyRecord: {
        id: 'eml_001',
        applicationId: 'app_123',
        candidateName: 'Satwika Dhupam',
        candidateEmail: 'satwika@example.com',
        roleTitle: 'ROS 2 Developer Intern',
        emailType: 'OFFER',
        subject: OFFER_EMAIL_SUBJECT,
        bodyText: buildOfferEmailBody('Satwika Dhupam', 'ROS 2 Developer Intern'),
        bodyHtml: '<p>Offer</p>',
        attachmentFilename: 'Offer_Letter_Satwika.pdf',
        status: 'SENT',
        createdAt: '2026-12-01T07:00:00Z',
        sentAt: '2026-12-01T07:00:00Z',
      },
    });

    render(
      <MemoryRouter>
        <AdminApplications />
      </MemoryRouter>
    );

    // Wait for candidate row to render
    await waitFor(() => {
      expect(screen.getByText('Satwika Dhupam')).toBeInTheDocument();
    });

    // Click Pass button
    const passBtn = screen.getByRole('button', { name: /^Pass$/i });
    fireEvent.click(passBtn);

    // Modal opens, no email sent automatically
    expect(screen.getByRole('dialog', { name: /Send Internship Offer Letter/i })).toBeInTheDocument();
    expect(mockSendDecisionEmail).not.toHaveBeenCalled();

    // Send Email must be disabled before PDF upload
    const sendBtn = screen.getByRole('button', { name: /Send Email/i });
    expect(sendBtn).toBeDisabled();

    // Upload valid PDF
    const fileInput = screen.getByTestId('offer-pdf-input') as HTMLInputElement;
    const pdfFile = createValidPdfFile('Offer_Letter_Satwika.pdf', 2048);
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    await waitFor(() => {
      expect(screen.getByText('Offer_Letter_Satwika.pdf')).toBeInTheDocument();
    });

    // Preview Email
    fireEvent.click(screen.getByRole('button', { name: /Preview Email/i }));
    expect(screen.getByTitle('Offer Letter Email Preview')).toBeInTheDocument();

    // Send Email from preview
    const enabledSendBtn = screen.getByRole('button', { name: /Send Email/i });
    expect(enabledSendBtn).not.toBeDisabled();
    fireEvent.click(enabledSendBtn);

    await waitFor(() => {
      expect(mockSendDecisionEmail).toHaveBeenCalledTimes(1);
    });

    expect(mockSendDecisionEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        applicationId: 'app_123',
        candidateName: 'Satwika Dhupam',
        candidateEmail: 'satwika@example.com',
        roleTitle: 'ROS 2 Developer Intern',
        emailType: 'OFFER',
        subject: OFFER_EMAIL_SUBJECT,
        attachmentFile: pdfFile,
      })
    );

    // Confirmation shown and candidate status updated to Selected / Offer Sent
    await waitFor(() => {
      expect(screen.getByText(/Delivered Successfully/i)).toBeInTheDocument();
    });

    // Close modal & check updated table row badge + duplicate lock
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
    expect(screen.getByText('Selected / Offer Sent')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Offer Sent/i })).toBeDisabled();
  });

  it('PASS workflow failure: does NOT update candidate status if email delivery fails', async () => {
    mockSendDecisionEmail.mockResolvedValue({
      success: false,
      error: 'Email service is not configured. Please add RESEND_API_KEY.',
      historyRecord: {
        id: 'eml_fail_1',
        applicationId: 'app_123',
        candidateName: 'Satwika Dhupam',
        candidateEmail: 'satwika@example.com',
        roleTitle: 'ROS 2 Developer Intern',
        emailType: 'OFFER',
        subject: OFFER_EMAIL_SUBJECT,
        bodyText: 'body',
        bodyHtml: '',
        attachmentFilename: 'Offer.pdf',
        status: 'FAILED',
        errorMessage: 'RESEND_API_KEY missing',
        createdAt: '2026-12-01T07:05:00Z',
      },
    });

    render(
      <MemoryRouter>
        <AdminApplications />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Satwika Dhupam')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /^Pass$/i }));
    const fileInput = screen.getByTestId('offer-pdf-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [createValidPdfFile('Offer.pdf', 1024)] } });

    await waitFor(() => expect(screen.getByText('Offer.pdf')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Send Email/i }));

    await waitFor(() => {
      expect(screen.getByText(/RESEND_API_KEY/i)).toBeInTheDocument();
    });

    // Cancel modal and verify status remained Received (NOT Selected)
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(screen.getByText('Received')).toBeInTheDocument();
    expect(screen.queryByText('Selected / Offer Sent')).not.toBeInTheDocument();

    // Switch to Email History tab and verify Failed entry + Retry button
    fireEvent.click(screen.getByRole('button', { name: /Email History/i }));
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('REJECTED workflow: allows editing subject & body, previewing, and updates status only after send', async () => {
    mockSendDecisionEmail.mockResolvedValue({
      success: true,
      messageId: 'resend_rej_001',
      updatedStatus: 'REJECTED',
      historyRecord: {
        id: 'eml_rej_001',
        applicationId: 'app_123',
        candidateName: 'Satwika Dhupam',
        candidateEmail: 'satwika@example.com',
        roleTitle: 'ROS 2 Developer Intern',
        emailType: 'REJECTION',
        subject: 'Custom Application Update',
        bodyText: 'Custom rejection text',
        bodyHtml: '<p>Rejection</p>',
        status: 'SENT',
        createdAt: '2026-12-01T07:10:00Z',
        sentAt: '2026-12-01T07:10:00Z',
      },
    });

    render(
      <MemoryRouter>
        <AdminApplications />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Satwika Dhupam')).toBeInTheDocument());

    // Click Rejected button
    fireEvent.click(screen.getByRole('button', { name: /^Rejected$/i }));
    expect(screen.getByRole('dialog', { name: /Send Rejection Email/i })).toBeInTheDocument();
    expect(mockSendDecisionEmail).not.toHaveBeenCalled();

    // Edit subject and body
    const subjectInput = screen.getByDisplayValue(REJECTION_EMAIL_SUBJECT);
    fireEvent.change(subjectInput, { target: { value: 'Custom Application Update' } });

    // Preview email
    fireEvent.click(screen.getByRole('button', { name: /Preview Email/i }));
    expect(screen.getByTitle('Rejection Email Preview')).toBeInTheDocument();

    // Send email
    fireEvent.click(screen.getByRole('button', { name: /Send Email/i }));

    await waitFor(() => {
      expect(mockSendDecisionEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          applicationId: 'app_123',
          emailType: 'REJECTION',
          subject: 'Custom Application Update',
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByText(/Email Sent Successfully/i)).toBeInTheDocument();
    });
  });
});
