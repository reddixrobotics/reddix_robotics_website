export type CandidateDecisionType = 'OFFER' | 'REJECTION';

export const OFFER_EMAIL_SUBJECT = 'Congratulations! Internship Offer – Reddix Robotics';
export const REJECTION_EMAIL_SUBJECT = 'Application Update – Reddix Robotics';
export const MAX_OFFER_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export function buildOfferEmailBody(candidateName: string, internshipRole: string): string {
  const safeName = candidateName.trim() || 'Candidate';
  const safeRole = internshipRole.trim() || 'Internship';
  return `Dear ${safeName},

Congratulations!

We are delighted to inform you that you have been selected for the position of ${safeRole} at Reddix Robotics.

Your skills, enthusiasm and interest impressed our team. We look forward to welcoming you to our organization.

Please find your official offer letter attached to this email. Kindly review the details and confirm your acceptance.

We look forward to working with you!

Best Regards,
HR Team
Reddix Robotics`;
}

export function buildRejectionEmailBody(candidateName: string, internshipRole: string): string {
  const safeName = candidateName.trim() || 'Candidate';
  const safeRole = internshipRole.trim() || 'Internship';
  return `Dear ${safeName},

Thank you for your interest in joining Reddix Robotics and for taking the time to apply for the ${safeRole} position.

After careful consideration, we regret to inform you that we are unable to move forward with your application at this time.

We appreciate your effort, enthusiasm and interest in our organization.

We wish you all the best in your future endeavours and hope you stay connected with us for upcoming opportunities.

Best Regards,
HR Team
Reddix Robotics`;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildBrandedDecisionEmailHtml(params: {
  emailType: CandidateDecisionType;
  candidateName: string;
  roleTitle: string;
  bodyText: string;
  attachmentFilename?: string;
  logoUrl?: string;
}): string {
  const isOffer = params.emailType === 'OFFER';
  const headerSubtitle = isOffer
    ? 'OFFICIAL INTERNSHIP OFFER'
    : 'CANDIDATE APPLICATION UPDATE';
  const badgeLabel = isOffer
    ? 'SELECTED • OFFER LETTER ATTACHED'
    : 'APPLICATION STATUS UPDATE';
  const logoSrc = params.logoUrl || 'https://reddixrobotics.com/logo.png';

  const paragraphsHtml = params.bodyText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = escapeHtml(block).replace(/\n/g, '<br />');
      return `<p style="margin:0 0 16px 0;color:#18181b;font-size:15px;line-height:1.68;">${lines}</p>`;
    })
    .join('\n');

  const attachmentBlock =
    isOffer && params.attachmentFilename
      ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;border:1px solid #fecaca;background-color:#fef2f2;border-radius:8px;">
        <tr>
          <td style="padding:16px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#dc2626;margin-bottom:4px;">Attached Document</div>
            <div style="font-size:14px;font-weight:700;color:#09090b;">${escapeHtml(params.attachmentFilename)}</div>
            <div style="font-size:12px;color:#52525b;margin-top:2px;">Official PDF Offer Letter — Please review and confirm your acceptance.</div>
          </td>
        </tr>
      </table>
    `
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(headerSubtitle)} - Reddix Robotics</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f4f5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7;box-shadow:0 4px 16px rgba(0,0,0,0.06);">
          <tr>
            <td style="height:6px;background-color:#dc2626;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td align="center" style="background-color:#ffffff;padding:24px 28px 18px 28px;border-bottom:1px solid #e4e4e7;">
              <img src="${escapeHtml(logoSrc)}" alt="Reddix Robotics" width="170" style="display:block;height:auto;max-width:170px;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td style="background-color:#09090b;padding:22px 28px;text-align:center;">
              <div style="display:inline-block;background-color:#dc2626;color:#ffffff;font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;padding:5px 12px;border-radius:999px;margin-bottom:10px;">
                ${escapeHtml(badgeLabel)}
              </div>
              <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:800;letter-spacing:0.02em;">
                ${escapeHtml(headerSubtitle)}
              </h1>
              <p style="margin:6px 0 0 0;color:#d4d4d8;font-size:13px;">
                Role: <strong style="color:#ffffff;">${escapeHtml(params.roleTitle)}</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px 24px 28px;background-color:#ffffff;">
              ${paragraphsHtml}
              ${attachmentBlock}
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 28px 28px;background-color:#ffffff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:2px solid #09090b;padding-top:18px;">
                <tr>
                  <td style="padding-top:16px;">
                    <div style="font-size:15px;font-weight:800;color:#09090b;letter-spacing:0.01em;">HR Team — Reddix Robotics</div>
                    <div style="font-size:12px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:0.06em;margin-top:2px;">Engineering &amp; Autonomous Systems</div>
                    <div style="margin-top:10px;font-size:13px;color:#3f3f46;line-height:1.6;">
                      Email: <a href="mailto:reddixrobotics@gmail.com" style="color:#dc2626;text-decoration:none;font-weight:600;">reddixrobotics@gmail.com</a><br />
                      Phone: <a href="tel:+917036780248" style="color:#09090b;text-decoration:none;font-weight:600;">+91 7036780248</a><br />
                      Website: <a href="https://reddixrobotics.com" style="color:#dc2626;text-decoration:none;font-weight:600;">https://reddixrobotics.com</a>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#09090b;padding:18px 28px;text-align:center;">
              <p style="margin:0;color:#a1a1aa;font-size:11px;line-height:1.5;">
                Reddix Robotics • Kukatpally, Hyderabad, Telangana, India<br />
                &copy; ${new Date().getFullYear()} Reddix Robotics. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function validateOfferPdfFile(file: File): Promise<{ valid: boolean; error?: string }> {
  if (!file) {
    return { valid: false, error: 'Please upload an official offer letter PDF.' };
  }

  const lowerName = (file.name || '').toLowerCase();
  if (!lowerName.endsWith('.pdf')) {
    return { valid: false, error: 'Only PDF (.pdf) files are accepted for offer letters.' };
  }

  if (file.type && file.type !== 'application/pdf') {
    return { valid: false, error: `Invalid file MIME type (${file.type}). Only application/pdf is allowed.` };
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected PDF file is empty (0 bytes).' };
  }

  if (file.size > MAX_OFFER_PDF_BYTES) {
    return { valid: false, error: 'PDF size must not exceed 10 MB.' };
  }

  // Verify %PDF- header magic bytes
  try {
    const headerSlice = file.slice(0, 5);
    const buf = await headerSlice.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const isPdfHeader =
      bytes.length >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d;
    if (!isPdfHeader) {
      return { valid: false, error: 'File content is not a valid PDF document.' };
    }
  } catch {
    // Fallback in non-browser/mocked environments without arrayBuffer on slice
  }

  return { valid: true };
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(';base64,') ? result.split(';base64,')[1] : result;
      if (!base64) {
        reject(new Error('Failed to encode PDF file to base64.'));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Unable to read uploaded PDF file.'));
    reader.readAsDataURL(file);
  });
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
