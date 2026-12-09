CREATE TABLE work_connectors (
 id VARCHAR(36) PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES users(id),
 name VARCHAR(100) NOT NULL, pair_hash VARCHAR(64) UNIQUE, credential_hash VARCHAR(64) UNIQUE,
 state VARCHAR(20) NOT NULL, expires_at TIMESTAMP NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, last_seen TIMESTAMP
);
CREATE TABLE work_chat_messages (
 id VARCHAR(36) PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES users(id),
 request_id VARCHAR(36) NOT NULL, request_text TEXT NOT NULL, reply_text TEXT,
 task_key VARCHAR(80) REFERENCES launch_tasks(task_key), state VARCHAR(30) NOT NULL,
 connector_id VARCHAR(36) REFERENCES work_connectors(id), receipt VARCHAR(1000),
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(owner_id,request_id)
);
CREATE INDEX work_chat_queue ON work_chat_messages(owner_id,state,created_at);
