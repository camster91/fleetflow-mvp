-- Best route: the place of each stop in its driver's planned route (1 is first).
-- Empty means not planned, so existing deliveries keep the order they have today.

ALTER TABLE "Delivery" ADD COLUMN "stopOrder" INTEGER;
