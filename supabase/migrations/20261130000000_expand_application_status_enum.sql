-- Migration to expand ApplicationStatus enum so PostgreSQL supports all status variants
DO $$
BEGIN
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'INTERVIEW_SCHEDULED';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'SCHEDULE_INTERVIEW';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'INTERVIEWING';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'PASSED';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'OFFERED';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'ACCEPTED';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'UNDER_REVIEW';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'REVIEWING';
    ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN undefined_object THEN null;
END $$;
