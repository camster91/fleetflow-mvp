-- A person owns at most one team. Replaces the lock that D1 cannot take.
DROP INDEX IF EXISTS "Team_ownerId_idx";
CREATE UNIQUE INDEX IF NOT EXISTS "Team_ownerId_key" ON "Team"("ownerId");
