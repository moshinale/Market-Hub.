-- When the customer last opened an order, so updates made after that can show as new.
ALTER TABLE "Order" ADD COLUMN "customerSeenAt" DATETIME;

-- Orders that already exist start as "seen", so nobody gets a pile of old notifications.
UPDATE "Order" SET "customerSeenAt" = CURRENT_TIMESTAMP;
