CREATE TABLE individual_private_shares (
 id UUID PRIMARY KEY,
 owner_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 recipient_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 resource_type VARCHAR(40) NOT NULL CHECK (resource_type IN ('HEALTH_REPORT','FINANCE_PLAN','FINANCE_TRANSACTION')),
 resource_id BIGINT NOT NULL,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT individual_private_share_people CHECK (owner_user_id <> recipient_user_id),
 CONSTRAINT individual_private_share_unique UNIQUE(owner_user_id,recipient_user_id,resource_type,resource_id)
);
CREATE INDEX individual_private_share_recipient ON individual_private_shares(recipient_user_id);
