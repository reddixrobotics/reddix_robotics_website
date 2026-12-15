import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.15'

const allowedOrigins = [
  'https://reddixrobotics.com',
  'https://www.reddixrobotics.com',
  'http://localhost:5173',
  'http://localhost:3000',
]

function getCorsHeaders(req: Request) {
  const origin = req.headers.get('Origin') ?? ''
  const isAllowed = allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : 'https://reddixrobotics.com',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const AUTHORIZED_INTERNAL_EMAILS = [
  'admin@reddixrobotics.com',
  'reddixrobotics@gmail.com',
  'info@reddixrobotics.com',
]
const AUTHORIZED_ADMIN_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'CAREER_MANAGER',
  'CONTENT_MANAGER',
  'ORDER_MANAGER',
]
const MAX_PDF_BYTES = 10 * 1024 * 1024 // 10 MB

function jsonResponse(body: Record<string, unknown>, status: number, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

function sanitizeText(value: unknown, maxLength = 5000): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\0/g, '').trim().slice(0, maxLength)
}

function sanitizeSingleLine(value: unknown, maxLength = 250): string {
  return sanitizeText(value, maxLength).replace(/[\r\n]+/g, ' ').trim()
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function decodeBase64ToBytes(base64Input: string): Uint8Array {
  const cleaned = base64Input.includes(';base64,')
    ? base64Input.split(';base64,')[1]
    : base64Input
  const normalized = cleaned.replace(/\s+/g, '')
  const binaryString = atob(normalized)
  const bytes = new Uint8Array(binaryString.length)
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes
}

function isPdfMagicBytes(bytes: Uint8Array): boolean {
  // "%PDF-" in ASCII: 0x25, 0x50, 0x44, 0x46, 0x2D
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  )
}

function buildBrandedDecisionEmailHtml(params: {
  emailType: 'OFFER' | 'REJECTION'
  candidateName: string
  roleTitle: string
  bodyText: string
  hasAttachment: boolean
  attachmentFilename?: string
}): string {
  const isOffer = params.emailType === 'OFFER'
  const headerSubtitle = isOffer
    ? 'OFFICIAL INTERNSHIP OFFER'
    : 'CANDIDATE APPLICATION UPDATE'
  const badgeLabel = isOffer ? 'SELECTED • OFFER LETTER ATTACHED' : 'APPLICATION STATUS UPDATE'

  const paragraphsHtml = params.bodyText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = escapeHtml(block).replace(/\n/g, '<br />')
      return `<p style="margin:0 0 16px 0;color:#18181b;font-size:15px;line-height:1.68;">${lines}</p>`
    })
    .join('\n')

  const attachmentBlock = isOffer && params.hasAttachment
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;border:1px solid #fecaca;background-color:#fef2f2;border-radius:8px;">
        <tr>
          <td style="padding:16px 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#dc2626;margin-bottom:4px;">Attached Document</div>
            <div style="font-size:14px;font-weight:700;color:#09090b;">${escapeHtml(params.attachmentFilename || 'Offer_Letter.pdf')}</div>
            <div style="font-size:12px;color:#52525b;margin-top:2px;">Official PDF Offer Letter — Please review and confirm your acceptance.</div>
          </td>
        </tr>
      </table>
    `
    : ''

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
          <!-- Red Top Brand Bar -->
          <tr>
            <td style="height:6px;background-color:#dc2626;font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- White Logo Header -->
          <tr>
            <td align="center" style="background-color:#ffffff;padding:24px 28px 18px 28px;border-bottom:1px solid #e4e4e7;">
              <img src="https://reddixrobotics.com/logo.png" alt="Reddix Robotics" width="170" style="display:block;height:auto;max-width:170px;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>

          <!-- Black Title Banner -->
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

          <!-- Email Body -->
          <tr>
            <td style="padding:32px 28px 24px 28px;background-color:#ffffff;">
              ${paragraphsHtml}
              ${attachmentBlock}
            </td>
          </tr>

          <!-- Official Signature Block -->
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

          <!-- Footer -->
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
</html>`
}

async function verifyAdminCaller(req: Request, supabaseAdmin: any) {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { user: null, isAdmin: false, error: 'Missing Authorization header' }
  }
  const token = authHeader.replace('Bearer ', '').trim()
  if (!token) {
    return { user: null, isAdmin: false, error: 'Empty bearer token' }
  }

  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !user) {
    return { user: null, isAdmin: false, error: 'Invalid or expired session token' }
  }

  const appRole = (user.app_metadata?.role as string | undefined)?.toUpperCase()
  if (appRole && AUTHORIZED_ADMIN_ROLES.includes(appRole)) {
    return { user, isAdmin: true, error: null }
  }

  // Fallback check against Admin table if role claim wasn't synced
  if (user.email) {
    const { data: adminRecord } = await supabaseAdmin
      .from('Admin')
      .select('role')
      .ilike('email', user.email)
      .maybeSingle()
    if (adminRecord?.role && AUTHORIZED_ADMIN_ROLES.includes(String(adminRecord.role).toUpperCase())) {
      return { user, isAdmin: true, error: null }
    }
  }

  return { user, isAdmin: false, error: 'Forbidden: Requires authorized admin privileges' }
}

async function insertEmailHistory(supabaseAdmin: any, record: Record<string, unknown>) {
  try {
    const { data, error } = await supabaseAdmin
      .from('CandidateEmailHistory')
      .insert(record)
      .select()
      .single()
    if (error) {
      console.error('Failed to insert CandidateEmailHistory record:', error.message)
      return null
    }
    return data
  } catch (err) {
    console.error('Exception inserting CandidateEmailHistory:', err)
    return null
  }
}

interface MailAttachment {
  filename: string
  contentBase64: string
}

type MailSendResult =
  | { ok: true; messageId: string | null }
  | { ok: false; status: number; error: string }

async function sendMailWithConfiguredProvider(params: {
  to: string
  subject: string
  html?: string
  text?: string
  attachment?: MailAttachment
}): Promise<MailSendResult> {
  const smtpUser = (
    Deno.env.get('SMTP_USER') ||
    Deno.env.get('GMAIL_USER') ||
    Deno.env.get('EMAIL_USER') ||
    ''
  ).trim()
  const smtpPassRaw =
    Deno.env.get('SMTP_PASS') ||
    Deno.env.get('GMAIL_APP_PASSWORD') ||
    Deno.env.get('EMAIL_PASS') ||
    ''
  const smtpPass = smtpPassRaw.replace(/\s+/g, '')

  // Prefer Gmail / custom SMTP when configured (does not require domain DNS verification)
  if (smtpUser && smtpPass) {
    try {
      const smtpHost = (Deno.env.get('SMTP_HOST') || 'smtp.gmail.com').trim()
      const smtpPort = Number(Deno.env.get('SMTP_PORT') || '465')
      const smtpFrom = (Deno.env.get('SMTP_FROM_EMAIL') || `Reddix Robotics <${smtpUser}>`).trim()

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      })

      const info = await transporter.sendMail({
        from: smtpFrom,
        to: params.to,
        replyTo: 'reddixrobotics@gmail.com',
        subject: params.subject,
        html: params.html || params.text,
        text: params.text,
        attachments: params.attachment
          ? [
              {
                filename: params.attachment.filename,
                content: params.attachment.contentBase64,
                encoding: 'base64',
                contentType: 'application/pdf',
              },
            ]
          : undefined,
      })

      return { ok: true, messageId: info?.messageId || null }
    } catch (smtpErr: any) {
      return {
        ok: false,
        status: 502,
        error: smtpErr?.message || 'SMTP email delivery failed',
      }
    }
  }

  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
  if (!RESEND_API_KEY) {
    return {
      ok: false,
      status: 503,
      error:
        'Email service is not configured. Please add SMTP_USER & SMTP_PASS (Gmail App Password) or RESEND_API_KEY to Supabase Edge Function Secrets.',
    }
  }

  const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'Reddix Robotics <noreply@reddixrobotics.com>'
  const resendPayload: Record<string, unknown> = {
    from: fromEmail,
    to: [params.to],
    reply_to: 'reddixrobotics@gmail.com',
    subject: params.subject,
    html: params.html || params.text,
    text: params.text,
  }

  if (params.attachment) {
    resendPayload.attachments = [
      {
        filename: params.attachment.filename,
        content: params.attachment.contentBase64,
      },
    ]
  }

  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify(resendPayload),
  })

  if (!resendRes.ok) {
    const providerErrText = await resendRes.text()
    let readableError = providerErrText
    try {
      const parsedErr = JSON.parse(providerErrText)
      readableError = parsedErr.message || parsedErr.error || providerErrText
    } catch {
      // keep raw text
    }
    return { ok: false, status: 502, error: readableError }
  }

  const resendData = await resendRes.json()
  return { ok: true, messageId: resendData?.id || null }
}

serve(async (req) => {
  const cors = getCorsHeaders(req)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

    const supabaseAdmin = createClient(
      supabaseUrl,
      serviceRoleKey || anonKey
    )

    const body = await req.json()
    const action = body?.action

    // ─── WORKFLOW 1 & 2: Candidate Offer Letter & Rejection Email ─────────────
    if (action === 'send_candidate_decision') {
      if (!serviceRoleKey) {
        return jsonResponse(
          { success: false, error: 'Server configuration error: SUPABASE_SERVICE_ROLE_KEY is missing.' },
          500,
          cors
        )
      }

      const authCheck = await verifyAdminCaller(req, supabaseAdmin)
      if (!authCheck.user) {
        return jsonResponse({ success: false, error: authCheck.error || 'Unauthorized' }, 401, cors)
      }
      if (!authCheck.isAdmin) {
        return jsonResponse({ success: false, error: authCheck.error || 'Forbidden' }, 403, cors)
      }

      const applicationId = sanitizeSingleLine(body.applicationId, 120)
      const candidateName = sanitizeSingleLine(body.candidateName, 160)
      const candidateEmail = sanitizeSingleLine(body.candidateEmail, 160).toLowerCase()
      const roleTitle = sanitizeSingleLine(body.roleTitle, 200)
      const emailType = sanitizeSingleLine(body.emailType, 20).toUpperCase()
      const subject = sanitizeSingleLine(body.subject, 250)
      const bodyText = sanitizeText(body.bodyText, 20000)

      if (!applicationId || !candidateName || !candidateEmail || !roleTitle || !subject || !bodyText) {
        return jsonResponse(
          { success: false, error: 'All candidate, role, subject, and body fields are required.' },
          400,
          cors
        )
      }

      if (!EMAIL_REGEX.test(candidateEmail)) {
        return jsonResponse({ success: false, error: 'Invalid candidate email address format.' }, 400, cors)
      }

      if (emailType !== 'OFFER' && emailType !== 'REJECTION') {
        return jsonResponse({ success: false, error: 'emailType must be OFFER or REJECTION.' }, 400, cors)
      }

      // Verify application exists in database
      const { data: appRow, error: appLookupError } = await supabaseAdmin
        .from('Application')
        .select('id, status, email, name')
        .eq('id', applicationId)
        .maybeSingle()

      if (appLookupError || !appRow) {
        return jsonResponse({ success: false, error: 'Candidate application record not found.' }, 404, cors)
      }

      // Prevent accidental duplicate sending if an email of this type was already SENT
      const { data: existingSent } = await supabaseAdmin
        .from('CandidateEmailHistory')
        .select('id, sentAt, status')
        .eq('applicationId', applicationId)
        .eq('emailType', emailType)
        .eq('status', 'SENT')
        .limit(1)
        .maybeSingle()

      if (existingSent) {
        return jsonResponse(
          {
            success: false,
            error: `A ${emailType === 'OFFER' ? 'Offer Letter' : 'Rejection'} email was already sent to this candidate. Duplicate sending is blocked.`,
          },
          409,
          cors
        )
      }

      // Validate PDF attachment (Mandatory for OFFER)
      let attachmentFilename: string | null = null
      let attachmentPath: string | null = null
      let attachmentSize: number | null = null
      let attachmentBase64: string | null = null

      if (emailType === 'OFFER') {
        const att = body.attachment
        if (!att || !att.filename || !att.contentBase64) {
          return jsonResponse(
            { success: false, error: 'Offer letter PDF attachment is mandatory before sending.' },
            400,
            cors
          )
        }

        const rawFilename = sanitizeSingleLine(att.filename, 180)
        if (!rawFilename.toLowerCase().endsWith('.pdf')) {
          return jsonResponse({ success: false, error: 'Attachment must be a valid .pdf file.' }, 400, cors)
        }

        const contentType = sanitizeSingleLine(att.contentType || 'application/pdf', 100).toLowerCase()
        if (contentType && contentType !== 'application/pdf') {
          return jsonResponse({ success: false, error: 'Invalid MIME type. Only application/pdf is allowed.' }, 400, cors)
        }

        let pdfBytes: Uint8Array
        try {
          pdfBytes = decodeBase64ToBytes(String(att.contentBase64))
        } catch {
          return jsonResponse({ success: false, error: 'Corrupted PDF base64 attachment payload.' }, 400, cors)
        }

        if (pdfBytes.length === 0) {
          return jsonResponse({ success: false, error: 'Uploaded PDF file is empty.' }, 400, cors)
        }

        if (pdfBytes.length > MAX_PDF_BYTES) {
          return jsonResponse({ success: false, error: 'PDF attachment exceeds the 10 MB maximum limit.' }, 400, cors)
        }

        if (!isPdfMagicBytes(pdfBytes)) {
          return jsonResponse(
            { success: false, error: 'File content is not a valid PDF document (invalid %PDF header).' },
            400,
            cors
          )
        }

        const safeName = rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_')
        attachmentFilename = rawFilename
        attachmentSize = pdfBytes.length
        attachmentBase64 = String(att.contentBase64).includes(';base64,')
          ? String(att.contentBase64).split(';base64,')[1].replace(/\s+/g, '')
          : String(att.contentBase64).replace(/\s+/g, '')

        // Upload PDF securely to private storage bucket
        const storagePath = `offer-letters/${applicationId}/${Date.now()}_${safeName}`
        const { error: uploadError } = await supabaseAdmin.storage
          .from('application-documents')
          .upload(storagePath, pdfBytes, {
            contentType: 'application/pdf',
            upsert: false,
          })

        if (uploadError) {
          const failedLog = await insertEmailHistory(supabaseAdmin, {
            id: `eml_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            applicationId,
            candidateName,
            candidateEmail,
            roleTitle,
            emailType,
            subject,
            bodyText,
            bodyHtml: '',
            attachmentFilename,
            attachmentPath: null,
            attachmentSize,
            status: 'FAILED',
            errorMessage: `PDF storage upload failed: ${uploadError.message}`,
            sentByAdminId: authCheck.user.id,
            sentByAdminEmail: authCheck.user.email || '',
            createdAt: new Date().toISOString(),
          })
          return jsonResponse(
            {
              success: false,
              error: `Failed to store offer letter PDF securely: ${uploadError.message}`,
              historyRecord: failedLog,
            },
            500,
            cors
          )
        }

        attachmentPath = storagePath
      }

      const bodyHtml = buildBrandedDecisionEmailHtml({
        emailType: emailType as 'OFFER' | 'REJECTION',
        candidateName,
        roleTitle,
        bodyText,
        hasAttachment: Boolean(attachmentBase64),
        attachmentFilename: attachmentFilename || undefined,
      })

      const sendResult = await sendMailWithConfiguredProvider({
        to: candidateEmail,
        subject,
        html: bodyHtml,
        text: bodyText,
        attachment:
          emailType === 'OFFER' && attachmentBase64 && attachmentFilename
            ? { filename: attachmentFilename, contentBase64: attachmentBase64 }
            : undefined,
      })

      if (!sendResult.ok) {
        const failedLog = await insertEmailHistory(supabaseAdmin, {
          id: `eml_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          applicationId,
          candidateName,
          candidateEmail,
          roleTitle,
          emailType,
          subject,
          bodyText,
          bodyHtml,
          attachmentFilename,
          attachmentPath,
          attachmentSize,
          status: 'FAILED',
          errorMessage:
            sendResult.status === 503
              ? sendResult.error
              : `Email provider rejected delivery: ${sendResult.error}`,
          sentByAdminId: authCheck.user.id,
          sentByAdminEmail: authCheck.user.email || '',
          createdAt: new Date().toISOString(),
        })

        return jsonResponse(
          {
            success: false,
            error:
              sendResult.status === 503
                ? sendResult.error
                : `Email delivery failed: ${sendResult.error}`,
            historyRecord: failedLog,
          },
          sendResult.status,
          cors
        )
      }

      const providerMessageId = sendResult.messageId
      const nowIso = new Date().toISOString()

      // Record successful email send in history
      const historyRecord = await insertEmailHistory(supabaseAdmin, {
        id: `eml_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        applicationId,
        candidateName,
        candidateEmail,
        roleTitle,
        emailType,
        subject,
        bodyText,
        bodyHtml,
        attachmentFilename,
        attachmentPath,
        attachmentSize,
        status: 'SENT',
        providerMessageId,
        errorMessage: null,
        sentByAdminId: authCheck.user.id,
        sentByAdminEmail: authCheck.user.email || '',
        createdAt: nowIso,
        sentAt: nowIso,
      })

      // Only AFTER confirmed delivery, update Application status in DB
      const targetDbStatus = emailType === 'OFFER' ? 'OFFERED' : 'REJECTED'
      let { error: statusUpdateErr } = await supabaseAdmin
        .from('Application')
        .update({ status: targetDbStatus, updatedAt: nowIso })
        .eq('id', applicationId)

      if (statusUpdateErr && statusUpdateErr.message?.includes('updatedAt')) {
        const retry = await supabaseAdmin
          .from('Application')
          .update({ status: targetDbStatus })
          .eq('id', applicationId)
        statusUpdateErr = retry.error
      }

      if (statusUpdateErr) {
        console.error('Email sent, but failed to update Application status:', statusUpdateErr.message)
      }

      return jsonResponse(
        {
          success: true,
          messageId: providerMessageId,
          updatedStatus: targetDbStatus,
          historyRecord,
        },
        200,
        cors
      )
    }

    // ─── STANDARD EMAIL FLOW (Contact form, Application Receipt, Admin Interview Invite) ─
    const supabaseClient = createClient(
      supabaseUrl,
      anonKey,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } }
    )

    const { data: { user } } = await supabaseClient.auth.getUser()
    const callerRole = (user?.app_metadata?.role as string | undefined)?.toUpperCase()
    let isAdmin = Boolean(callerRole && AUTHORIZED_ADMIN_ROLES.includes(callerRole))

    if (!isAdmin && user?.email && serviceRoleKey) {
      const { data: adminRecord } = await supabaseAdmin
        .from('Admin')
        .select('role')
        .ilike('email', user.email)
        .maybeSingle()
      isAdmin = Boolean(adminRecord?.role && AUTHORIZED_ADMIN_ROLES.includes(String(adminRecord.role).toUpperCase()))
    }

    const to = sanitizeSingleLine(body.to, 160)
    const subject = sanitizeSingleLine(body.subject, 250)
    const html = typeof body.html === 'string' ? body.html : undefined
    const text = typeof body.text === 'string' ? body.text : undefined

    if (!to || !subject) {
      return jsonResponse({ error: 'Missing required fields: to, subject' }, 400, cors)
    }

    if (!EMAIL_REGEX.test(to)) {
      return jsonResponse({ error: 'Invalid recipient email format' }, 400, cors)
    }

    // Security Hardening: Anti-Open-Relay Gate
    // Non-admins can ONLY send to internal Reddix addresses or automated application receipts
    if (!isAdmin) {
      const isInternalStaffTarget = AUTHORIZED_INTERNAL_EMAILS.includes(to.toLowerCase())
      const isApplicationReceipt = subject.startsWith('Application Received: Reddix Robotics')

      if (!isInternalStaffTarget && !isApplicationReceipt) {
        return jsonResponse(
          { error: 'Forbidden: Only authorized admins can send custom candidate emails.' },
          403,
          cors
        )
      }
    }

    const sendResult = await sendMailWithConfiguredProvider({
      to,
      subject,
      html,
      text,
    })

    if (!sendResult.ok) {
      const errorMessage =
        sendResult.status === 503 ? sendResult.error : `Email provider error: ${sendResult.error}`
      return jsonResponse({ success: false, error: errorMessage }, sendResult.status, cors)
    }

    return jsonResponse({ success: true, id: sendResult.messageId }, 200, cors)
  } catch (error: any) {
    return jsonResponse({ success: false, error: error.message || 'Internal error' }, 400, cors)
  }
})
