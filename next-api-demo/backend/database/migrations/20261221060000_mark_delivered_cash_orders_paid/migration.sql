-- Cash is collected at the door, but delivered cash orders were left as "pending".
-- New deliveries are marked paid by the staff order route; this corrects older ones.
UPDATE "Order"
SET "paymentStatus" = 'paid'
WHERE "paymentMethod" = 'cod' AND "status" = 'delivered' AND "paymentStatus" = 'pending';
