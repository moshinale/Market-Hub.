-- Existing accounts were created before email verification was available.
-- Keep those users able to sign in; new signups must verify their email.
UPDATE "User"
SET "emailVerifiedAt" = CURRENT_TIMESTAMP
WHERE "emailVerifiedAt" IS NULL;
