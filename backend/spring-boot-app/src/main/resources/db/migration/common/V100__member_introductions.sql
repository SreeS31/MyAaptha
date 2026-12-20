ALTER TABLE app_settings ADD COLUMN introductions_enabled BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE member_introductions (
  id VARCHAR(36) PRIMARY KEY,
  sender_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  via_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  low_id BIGINT NOT NULL,
  high_id BIGINT NOT NULL,
  purpose VARCHAR(32) NOT NULL,
  status VARCHAR(12) NOT NULL CHECK(status IN ('PENDING','ACCEPTED','DECLINED')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(low_id,high_id),
  CHECK(low_id < high_id AND via_id<>sender_id AND via_id<>recipient_id),
  CHECK((low_id=sender_id AND high_id=recipient_id) OR (low_id=recipient_id AND high_id=sender_id))
);
CREATE INDEX introduction_inbox ON member_introductions(recipient_id,status,created_at);
CREATE INDEX introduction_outbox ON member_introductions(sender_id,status,created_at);
CREATE INDEX introduction_via ON member_introductions(via_id,status);
CREATE INDEX introduction_public_friends ON relationships(owner_user_id,visibility_scope,type,id);
