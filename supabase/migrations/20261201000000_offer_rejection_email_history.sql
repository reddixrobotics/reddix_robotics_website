-- ==============================================================================
-- OFFER LETTER & REJECTION EMAIL WORKFLOW + CANDIDATE EMAIL HISTORY MIGRATION
-- ==============================================================================

-- 1. Expand ApplicationStatus enum to support all workflow statuses cleanly
DO $$
BEGIN
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'RECEIVED';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'UNDER_REVIEW';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'INTERVIEW_SCHEDULED';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'OFFERED';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'OFFER_SENT';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'SELECTED';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN undefined_object THEN null;
END $$;

-- 2. Create CandidateEmailHistory table to track all Offer & Rejection emails
CREATE TABLE IF NOT EXISTS "public"."CandidateEmailHistory" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT REFERENCES "public"."Application"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "candidateName" TEXT NOT NULL,
    "candidateEmail" TEXT NOT NULL,
    "roleTitle" TEXT NOT NULL,
    "emailType" TEXT NOT NULL CHECK ("emailType" IN ('OFFER', 'REJECTION')),
    "subject" TEXT NOT NULL,
    "bodyText" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "attachmentFilename" TEXT,
    "attachmentPath" TEXT,
    "attachmentSize" INTEGER,
    "status" TEXT NOT NULL CHECK ("status" IN ('SENT', 'FAILED')),
    "providerMessageId" TEXT,
    "errorMessage" TEXT,
    "sentByAdminId" TEXT,
    "sentByAdminEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "CandidateEmailHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CandidateEmailHistory_applicationId_idx" ON "public"."CandidateEmailHistory"("applicationId");
CREATE INDEX IF NOT EXISTS "CandidateEmailHistory_candidateEmail_idx" ON "public"."CandidateEmailHistory"("candidateEmail");
CREATE INDEX IF NOT EXISTS "CandidateEmailHistory_emailType_idx" ON "public"."CandidateEmailHistory"("emailType");
CREATE INDEX IF NOT EXISTS "CandidateEmailHistory_status_idx" ON "public"."CandidateEmailHistory"("status");
CREATE INDEX IF NOT EXISTS "CandidateEmailHistory_createdAt_idx" ON "public"."CandidateEmailHistory"("createdAt" DESC);

-- 3. Enable RLS on CandidateEmailHistory and restrict strictly to authorized admins
ALTER TABLE "public"."CandidateEmailHistory" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "candidate_email_history_admin_select" ON "public"."CandidateEmailHistory";
CREATE POLICY "candidate_email_history_admin_select"
ON "public"."CandidateEmailHistory" FOR SELECT
TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "candidate_email_history_admin_insert" ON "public"."CandidateEmailHistory";
CREATE POLICY "candidate_email_history_admin_insert"
ON "public"."CandidateEmailHistory" FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "candidate_email_history_admin_update" ON "public"."CandidateEmailHistory";
CREATE POLICY "candidate_email_history_admin_update"
ON "public"."CandidateEmailHistory" FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 4. Ensure private storage bucket for offer letters exists and restrict to authorized admins
INSERT INTO storage.buckets (id, name, public)
VALUES ('application-documents', 'application-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "application_documents_admin_all" ON storage.objects;
CREATE POLICY "application_documents_admin_all"
ON storage.objects FOR ALL
TO authenticated
USING (bucket_id = 'application-documents' AND public.is_admin())
WITH CHECK (bucket_id = 'application-documents' AND public.is_admin());
