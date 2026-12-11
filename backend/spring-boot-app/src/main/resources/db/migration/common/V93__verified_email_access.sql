ALTER TABLE users ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE users SET email_verified=TRUE
WHERE account_status='ACTIVE' AND identity_type='ACCOUNT' AND claim_status='EMAIL_VERIFIED' AND email IS NOT NULL;
