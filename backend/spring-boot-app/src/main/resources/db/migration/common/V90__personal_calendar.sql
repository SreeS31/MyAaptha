CREATE TABLE calendar_events (
 id VARCHAR(36) PRIMARY KEY,
 owner_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 version BIGINT NOT NULL DEFAULT 0,
 payload TEXT NOT NULL,
 updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX calendar_events_owner ON calendar_events(owner_user_id,updated_at);
CREATE TABLE calendar_invitations (
 event_id VARCHAR(36) NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
 user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 response VARCHAR(12) NOT NULL DEFAULT 'PENDING' CHECK(response IN ('PENDING','GOING','MAYBE','DECLINED')),
 notified_version BIGINT NOT NULL DEFAULT -1,
 PRIMARY KEY(event_id,user_id)
);
CREATE INDEX calendar_invitations_user ON calendar_invitations(user_id,event_id);
CREATE TABLE calendar_greetings (
 user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 source_key VARCHAR(100) NOT NULL,
 occurrence_date DATE NOT NULL,
 recipient_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 PRIMARY KEY(user_id,source_key,occurrence_date,recipient_id)
);
