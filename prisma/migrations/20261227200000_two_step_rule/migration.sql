-- Owners and admins sign in with two steps. On for every company; an owner
-- can switch it off under Security, Protection.
ALTER TABLE "FraudSettings" ADD COLUMN "requireTwoStep" BOOLEAN NOT NULL DEFAULT true;
-- The day by which this person has to have it on; set when they are first told.
ALTER TABLE "User" ADD COLUMN "twoStepDueAt" TIMESTAMP(3);
