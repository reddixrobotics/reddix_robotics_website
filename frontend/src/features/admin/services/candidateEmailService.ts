import { supabase } from '@/lib/supabase';

export interface InterviewSchedulePayload {
  applicantName: string;
  email: string;
  opportunity: string;
  date: string;
  time: string;
  meetingLink: string;
  notes?: string;
}

export interface CandidatePassPayload {
  applicantName: string;
  email: string;
  opportunity: string;
}

export interface CandidateRejectionPayload {
  applicantName: string;
  email: string;
  opportunity: string;
}

export const candidateEmailService = {
  /**
   * Sends an official interview invitation with date, time, and meeting link.
   */
  async sendInterviewInvitation(payload: InterviewSchedulePayload): Promise<{ success: boolean; message: string }> {
    const { applicantName, email, opportunity, date, time, meetingLink, notes } = payload;
    
    // Format human-friendly date
    let formattedDate = date;
    try {
      const d = new Date(date);
      if (!isNaN(d.getTime())) {
        formattedDate = d.toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        });
      }
    } catch {
      formattedDate = date;
    }

    const subject = `Interview Scheduled: ${opportunity} at Reddix Robotics`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 24px; }
    .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
    .header { background: #b91c1c; color: #ffffff; padding: 28px; text-align: center; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
    .header p { margin: 6px 0 0; opacity: 0.9; font-size: 14px; }
    .content { padding: 32px; font-size: 15px; line-height: 1.6; }
    .highlight-box { background: #f1f5f9; border-left: 4px solid #b91c1c; padding: 18px 20px; border-radius: 8px; margin: 24px 0; }
    .highlight-item { margin: 8px 0; font-size: 14px; }
    .highlight-label { font-weight: 700; color: #475569; display: inline-block; width: 110px; }
    .btn-container { text-align: center; margin: 30px 0; }
    .btn { display: inline-block; background: #b91c1c; color: #ffffff !important; padding: 14px 28px; font-size: 15px; font-weight: 700; text-decoration: none; border-radius: 10px; }
    .footer { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 32px; text-align: center; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>REDDIX ROBOTICS</h1>
      <p>Technical Interview Invitation</p>
    </div>
    <div class="content">
      <p>Dear <strong>${applicantName}</strong>,</p>
      
      <p>Thank you for applying for the <strong>${opportunity}</strong> position at Reddix Robotics. Our team has reviewed your background and we are pleased to invite you for an interview!</p>
      
      <div class="highlight-box">
        <div class="highlight-item"><span class="highlight-label">Role:</span> <strong>${opportunity}</strong></div>
        <div class="highlight-item"><span class="highlight-label">Date:</span> <strong>${formattedDate}</strong></div>
        <div class="highlight-item"><span class="highlight-label">Time:</span> <strong>${time} IST</strong></div>
        <div class="highlight-item"><span class="highlight-label">Platform:</span> Online Video Call</div>
      </div>

      <div class="btn-container">
        <a href="${meetingLink}" class="btn" target="_blank">Join Interview Meeting</a>
      </div>

      <p style="font-size: 13px; color: #64748b; word-break: break-all;">
        If the button above does not work, copy and paste this link in your browser:<br>
        <a href="${meetingLink}" style="color: #b91c1c;">${meetingLink}</a>
      </p>

      ${notes ? `<p><strong>Note from the team:</strong><br>${notes}</p>` : ''}

      <p>Please test your microphone, camera, and internet connection a few minutes before the meeting time. If you have any conflict, please reply to this email in advance.</p>

      <p>We look forward to meeting you!</p>

      <p style="margin-top: 28px;">
        Warm regards,<br>
        <strong>Talent Acquisition & Robotics Team</strong><br>
        Reddix Robotics Private Limited
      </p>
    </div>
    <div class="footer">
      Reddix Robotics • Kukatpally, Hyderabad, Telangana, India<br>
      © ${new Date().getFullYear()} Reddix Robotics. All rights reserved.
    </div>
  </div>
</body>
</html>
    `;

    const text = `
Dear ${applicantName},

Thank you for applying for the ${opportunity} position at Reddix Robotics. We are pleased to invite you for an interview!

Interview Details:
- Role: ${opportunity}
- Date: ${formattedDate}
- Time: ${time} IST
- Meeting Link: ${meetingLink}

${notes ? `Note from the team: ${notes}\n` : ''}
Please join the meeting link on time. We look forward to speaking with you!

Warm regards,
Reddix Robotics Team
    `;

    try {
      const { data, error } = await supabase.functions.invoke('send-email', {
        body: { to: email, subject, html, text }
      });
      if (error) {
        console.warn('send-email function error:', error);
      }
      return { success: !error, message: error ? error.message : 'Interview invitation sent successfully' };
    } catch (err: any) {
      console.warn('Failed to invoke send-email function:', err);
      return { success: false, message: err.message || 'Failed to send email' };
    }
  },

  /**
   * Sends an automatic congratulatory selection email when candidate passes.
   */
  async sendPassNotification(payload: CandidatePassPayload): Promise<{ success: boolean; message: string }> {
    const { applicantName, email, opportunity } = payload;
    const subject = `Congratulations! You have passed the selection process - Reddix Robotics`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 24px; }
    .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
    .header { background: #15803d; color: #ffffff; padding: 28px; text-align: center; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px; }
    .header p { margin: 6px 0 0; opacity: 0.9; font-size: 14px; }
    .content { padding: 32px; font-size: 15px; line-height: 1.6; }
    .badge { display: inline-block; background: #dcfce7; color: #15803d; padding: 6px 14px; font-weight: 800; border-radius: 20px; font-size: 13px; margin-bottom: 12px; }
    .steps-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin: 24px 0; }
    .steps-title { font-weight: 700; color: #0f172a; margin-bottom: 10px; font-size: 14px; }
    .footer { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 32px; text-align: center; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>REDDIX ROBOTICS</h1>
      <p>Selection Status: Passed 🎉</p>
    </div>
    <div class="content">
      <div class="badge">APPLICATION PASSED</div>
      <p>Dear <strong>${applicantName}</strong>,</p>
      
      <p>We are delighted to inform you that you have <strong>successfully passed</strong> the selection and evaluation process for the <strong>${opportunity}</strong> position at Reddix Robotics!</p>
      
      <p>Our team was thoroughly impressed by your performance, foundational problem-solving aptitude, and passion for advancing robotics and automation.</p>

      <div class="steps-box">
        <div class="steps-title">What Happens Next?</div>
        <ol style="margin: 0; padding-left: 20px; font-size: 13.5px; color: #334155;">
          <li style="margin-bottom: 8px;"><strong>Official Offer & Onboarding:</strong> Our HR and administration team will prepare your formal documentation and offer details.</li>
          <li style="margin-bottom: 8px;"><strong>Orientation Details:</strong> You will receive orientation schedule, start date instructions, and repository access guidance.</li>
          <li><strong>Confirmation:</strong> Feel free to reply to this email if you have any questions or schedule constraints.</li>
        </ol>
      </div>

      <p>Congratulations once again! We are excited about the potential of welcoming you to our team.</p>

      <p style="margin-top: 28px;">
        Warm regards,<br>
        <strong>Talent Acquisition & Leadership Team</strong><br>
        Reddix Robotics Private Limited
      </p>
    </div>
    <div class="footer">
      Reddix Robotics • Kukatpally, Hyderabad, Telangana, India<br>
      © ${new Date().getFullYear()} Reddix Robotics. All rights reserved.
    </div>
  </div>
</body>
</html>
    `;

    const text = `
Dear ${applicantName},

Congratulations! We are delighted to inform you that you have successfully passed the selection and evaluation process for the ${opportunity} position at Reddix Robotics!

Our HR and administration team will follow up shortly with your official documentation, start date, and onboarding details.

Congratulations once again!

Warm regards,
Reddix Robotics Team
    `;

    try {
      const { data, error } = await supabase.functions.invoke('send-email', {
        body: { to: email, subject, html, text }
      });
      if (error) {
        console.warn('send-email function error:', error);
      }
      return { success: !error, message: error ? error.message : 'Selection notification sent successfully' };
    } catch (err: any) {
      console.warn('Failed to invoke send-email function:', err);
      return { success: false, message: err.message || 'Failed to send email' };
    }
  },

  /**
   * Sends polite status update email if candidate is not selected.
   */
  async sendRejectionNotification(payload: CandidateRejectionPayload): Promise<{ success: boolean; message: string }> {
    const { applicantName, email, opportunity } = payload;
    const subject = `Application Update: ${opportunity} - Reddix Robotics`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 24px; }
    .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; }
    .header { background: #475569; color: #ffffff; padding: 24px; text-align: center; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 800; }
    .content { padding: 32px; font-size: 15px; line-height: 1.6; }
    .footer { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 32px; text-align: center; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>REDDIX ROBOTICS</h1>
    </div>
    <div class="content">
      <p>Dear <strong>${applicantName}</strong>,</p>
      
      <p>Thank you for taking the time to apply for the <strong>${opportunity}</strong> position at Reddix Robotics. We appreciated learning about your experience and qualifications.</p>
      
      <p>While we received many compelling applications, we have chosen to proceed with other candidates whose profiles more closely align with our current project requirements for this cohort.</p>

      <p>We will keep your profile in our candidate pool for future openings that match your skills. We wish you every success in your ongoing engineering career.</p>

      <p style="margin-top: 28px;">
        Sincerely,<br>
        <strong>Recruitment Team</strong><br>
        Reddix Robotics Private Limited
      </p>
    </div>
    <div class="footer">
      Reddix Robotics • Kukatpally, Hyderabad, Telangana, India
    </div>
  </div>
</body>
</html>
    `;

    const text = `
Dear ${applicantName},

Thank you for applying for the ${opportunity} position at Reddix Robotics. After careful consideration, we have decided to move forward with other candidates whose profiles align more closely with our current requirements.

We appreciate your interest and wish you the very best in your career pursuits.

Sincerely,
Reddix Robotics Recruitment Team
    `;

    try {
      const { data, error } = await supabase.functions.invoke('send-email', {
        body: { to: email, subject, html, text }
      });
      return { success: !error, message: error ? error.message : 'Rejection notification sent' };
    } catch (err: any) {
      console.warn('Failed to invoke send-email function:', err);
      return { success: false, message: err.message || 'Failed to send email' };
    }
  }
};
