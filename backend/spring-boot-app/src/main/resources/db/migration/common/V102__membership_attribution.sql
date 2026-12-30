-- Historical memberships have no reliable inviter. Never infer one from ownership.
ALTER TABLE relationships ADD COLUMN added_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE circle_members ADD COLUMN added_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX idx_relationship_inviter ON relationships(added_by_user_id);
CREATE INDEX idx_circle_member_inviter ON circle_members(added_by_user_id);
