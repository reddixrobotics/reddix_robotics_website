import { supabase } from '@/lib/supabase';
import {
  type CandidateDecisionType,
  readFileAsBase64,
} from '@/features/admin/utils/candidateEmailTemplates';

export interface InterviewSchedulePayload {
  applicantName: string;
  email: string;
  opportunity: string;
  date: string;
  time: string;
  meetingLink: string;
  notes?: string;
}

export interface EmailDispatchResult {
  success: boolean;
  isMock: boolean;
  message: string;
  gmailUrl: string;
  mailtoUrl: string;
  subject: string;
  body: string;
}

export interface CandidateEmailHistoryRecord {
  id: string;
  applicationId: string | null;
  candidateName: string;
  candidateEmail: string;
  roleTitle: string;
  emailType: CandidateDecisionType;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  attachmentFilename?: string | null;
  attachmentPath?: string | null;
  attachmentSize?: number | null;
  status: 'SENT' | 'FAILED';
  providerMessageId?: string | null;
  errorMessage?: string | null;
  sentByAdminId?: string | null;
  sentByAdminEmail?: string | null;
  createdAt: string;
  sentAt?: string | null;
}

export interface SendDecisionEmailParams {
  applicationId: string;
  candidateName: string;
  candidateEmail: string;
  roleTitle: string;
  emailType: CandidateDecisionType;
  subject: string;
  bodyText: string;
  attachmentFile?: File | null;
}

export interface SendDecisionEmailResult {
  success: boolean;
  messageId?: string;
  updatedStatus?: string;
  historyRecord?: CandidateEmailHistoryRecord | null;
  error?: string;
  statusCode?: number;
}

export function buildGmailComposeUrl(to: string, subject: string, body: string): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildMailtoUrl(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function extractEdgeFunctionError(error: any, fallbackMessage: string): Promise<{ message: string; statusCode?: number; historyRecord?: CandidateEmailHistoryRecord | null }> {
  if (!error) return { message: fallbackMessage };
  let message = error.message || fallbackMessage;
  let statusCode: number | undefined;
  let historyRecord: CandidateEmailHistoryRecord | null = null;

  try {
    const ctx = error.context;
    if (ctx && typeof ctx.status === 'number') {
      statusCode = ctx.status;
    }
    if (ctx && typeof ctx.json === 'function') {
      const parsed = await ctx.clone().json().catch(() => null);
      if (parsed) {
        if (parsed.error) message = parsed.error;
        else if (parsed.message) message = parsed.message;
        if (parsed.historyRecord) historyRecord = parsed.historyRecord;
      }
    }
  } catch {
    // keep fallback
  }

  return { message, statusCode, historyRecord };
}

export const candidateEmailService = {
  /**
   * Sends an official Offer Letter (with mandatory PDF) or Rejection email via the secure backend Edge Function.
   * Never mocks success; updates Application status only when email provider confirms delivery.
   */
  async sendDecisionEmail(params: SendDecisionEmailParams): Promise<SendDecisionEmailResult> {
    const {
      applicationId,
      candidateName,
      candidateEmail,
      roleTitle,
      emailType,
      subject,
      bodyText,
      attachmentFile,
    } = params;

    let attachmentPayload: { filename: string; contentType: string; contentBase64: string } | undefined;

    if (emailType === 'OFFER') {
      if (!attachmentFile) {
        return {
          success: false,
          error: 'Official Offer Letter PDF attachment is mandatory before sending.',
          statusCode: 400,
        };
      }
      const contentBase64 = await readFileAsBase64(attachmentFile);
      attachmentPayload = {
        filename: attachmentFile.name,
        contentType: attachmentFile.type || 'application/pdf',
        contentBase64,
      };
    }

    const { data, error } = await supabase.functions.invoke('send-email', {
      body: {
        action: 'send_candidate_decision',
        applicationId,
        candidateName: candidateName.trim(),
        candidateEmail: candidateEmail.trim(),
        roleTitle: roleTitle.trim(),
        emailType,
        subject: subject.trim(),
        bodyText: bodyText.trim(),
        attachment: attachmentPayload,
      },
    });

    if (error) {
      const parsed = await extractEdgeFunctionError(error, 'Failed to send email via backend provider.');
      return {
        success: false,
        error: parsed.message,
        statusCode: parsed.statusCode,
        historyRecord: parsed.historyRecord,
      };
    }

    if (!data?.success) {
      return {
        success: false,
        error: data?.error || data?.message || 'Email delivery could not be confirmed.',
        historyRecord: data?.historyRecord || null,
      };
    }

    return {
      success: true,
      messageId: data.messageId,
      updatedStatus: data.updatedStatus,
      historyRecord: data.historyRecord || null,
    };
  },

  /**
   * Fetches all candidate decision email history logs for the Admin Dashboard.
   */
  async getEmailHistory(): Promise<{ records: CandidateEmailHistoryRecord[]; tableMissing?: boolean }> {
    const { data, error } = await supabase
      .from('CandidateEmailHistory')
      .select('*')
      .order('createdAt', { ascending: false });

    if (error) {
      const msg = (error.message || '').toLowerCase();
      if (error.code === '42P01' || msg.includes('does not exist') || msg.includes('schema cache')) {
        return { records: [], tableMissing: true };
      }
      throw error;
    }

    return { records: (data || []) as CandidateEmailHistoryRecord[], tableMissing: false };
  },

  /**
   * Generates a short-lived signed URL for an archived offer letter PDF in private storage.
   */
  async getAttachmentSignedUrl(attachmentPath: string): Promise<string | null> {
    if (!attachmentPath) return null;
    const { data, error } = await supabase.storage
      .from('application-documents')
      .createSignedUrl(attachmentPath, 300);
    if (error || !data?.signedUrl) {
      throw new Error(error?.message || 'Could not generate download link for attachment.');
    }
    return data.signedUrl;
  },

  /**
   * Sends an official interview invitation with date, time, and meeting link.
   */
  async sendInterviewInvitation(payload: InterviewSchedulePayload): Promise<EmailDispatchResult> {
    const { applicantName, email, opportunity, date, time, meetingLink, notes } = payload;

    let formattedDate = date;
    try {
      const d = new Date(date);
      if (!isNaN(d.getTime())) {
        formattedDate = d.toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });
      }
    } catch {
      formattedDate = date;
    }

    const subject = `Interview Scheduled: ${opportunity} at Reddix Robotics`;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background-color:#f4f4f5;color:#18181b;margin:0;padding:24px 12px;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;border:1px solid #e4e4e7;overflow:hidden;">
          <tr><td style="height:6px;background:#dc2626;"></td></tr>
          <tr>
            <td align="center" style="background:#ffffff;padding:22px 28px;border-bottom:1px solid #e4e4e7;">
              <img src="https://reddixrobotics.com/logo.png" alt="Reddix Robotics" width="160" style="display:block;height:auto;" />
            </td>
          </tr>
          <tr>
            <td style="background:#09090b;color:#ffffff;padding:22px 28px;text-align:center;">
              <h1 style="margin:0;font-size:20px;font-weight:800;">TECHNICAL INTERVIEW INVITATION</h1>
              <p style="margin:6px 0 0;color:#d4d4d8;font-size:13px;">${opportunity}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:15px;line-height:1.6;">
              <p>Dear <strong>${applicantName}</strong>,</p>
              <p>Thank you for applying for the <strong>${opportunity}</strong> position at Reddix Robotics. We are pleased to invite you for an interview!</p>
              <div style="background:#f4f4f5;border-left:4px solid #dc2626;padding:16px 18px;border-radius:8px;margin:20px 0;">
                <div style="margin:6px 0;"><strong>Role:</strong> ${opportunity}</div>
                <div style="margin:6px 0;"><strong>Date:</strong> ${formattedDate}</div>
                <div style="margin:6px 0;"><strong>Time:</strong> ${time} IST</div>
              </div>
              <div style="text-align:center;margin:26px 0;">
                <a href="${meetingLink}" style="display:inline-block;background:#dc2626;color:#ffffff;padding:13px 26px;font-size:14px;font-weight:700;text-decoration:none;border-radius:8px;" target="_blank">Join Interview Meeting</a>
              </div>
              ${notes ? `<p><strong>Note from the team:</strong><br>${notes}</p>` : ''}
              <p style="margin-top:24px;">Best Regards,<br><strong>HR Team</strong><br>Reddix Robotics<br>Email: reddixrobotics@gmail.com | Phone: +91 7036780248</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = `Dear ${applicantName},

Thank you for applying for the ${opportunity} position at Reddix Robotics. We are pleased to invite you for an interview!

Interview Details:
- Role: ${opportunity}
- Date: ${formattedDate}
- Time: ${time} IST
- Meeting Link: ${meetingLink}

${notes ? `Note from the team: ${notes}\n\n` : ''}Best Regards,
HR Team
Reddix Robotics
Email: reddixrobotics@gmail.com | Phone: +91 7036780248`;

    const gmailUrl = buildGmailComposeUrl(email, subject, text);
    const mailtoUrl = buildMailtoUrl(email, subject, text);

    try {
      const { data, error } = await supabase.functions.invoke('send-email', {
        body: { to: email, subject, html, text },
      });

      if (error) {
        const parsed = await extractEdgeFunctionError(error, 'Failed to send interview invitation.');
        return {
          success: false,
          isMock: false,
          message: parsed.message,
          gmailUrl,
          mailtoUrl,
          subject,
          body: text,
        };
      }

      const isSuccess = Boolean(data?.success);
      return {
        success: isSuccess,
        isMock: false,
        message: isSuccess ? 'Interview invitation sent successfully' : (data?.error || 'Failed to send email'),
        gmailUrl,
        mailtoUrl,
        subject,
        body: text,
      };
    } catch (err: any) {
      return {
        success: false,
        isMock: false,
        message: err.message || 'Failed to send email',
        gmailUrl,
        mailtoUrl,
        subject,
        body: text,
      };
    }
  },
};
