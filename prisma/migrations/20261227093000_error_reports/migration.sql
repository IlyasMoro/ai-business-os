-- The error alarm: one row per kind of error, counted, for the platform operator.
CREATE TABLE "ErrorReport" (
  "id" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "place" TEXT NOT NULL,
  "stack" TEXT,
  "digest" TEXT,
  "count" INTEGER NOT NULL DEFAULT 1,
  "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastCompany" TEXT,
  "toldAt" TIMESTAMP(3),
  "solvedAt" TIMESTAMP(3),
  CONSTRAINT "ErrorReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ErrorReport_fingerprint_key" ON "ErrorReport"("fingerprint");
CREATE INDEX "ErrorReport_solvedAt_lastAt_idx" ON "ErrorReport"("solvedAt", "lastAt");
