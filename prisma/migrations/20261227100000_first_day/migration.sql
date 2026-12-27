-- The guided first day: steps the owner chose to skip, and when it was closed.
ALTER TABLE "Company" ADD COLUMN "startSkipped" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], ADD COLUMN "startClosedAt" TIMESTAMP(3);
