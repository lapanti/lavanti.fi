-- Apply once after 0006, before deploying the new /api/suosittele handlers.
-- Existing rows and inserts from the old handler keep their pending semantics.
-- See ARCHITECTURE.md for rollout, recovery and rollback.
ALTER TABLE recommendation_submissions
    ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('uploading', 'pending', 'deleting'));
