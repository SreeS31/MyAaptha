CREATE TABLE shared_tree_contributions (
 relationship_id BIGINT PRIMARY KEY REFERENCES relationships(id) ON DELETE CASCADE,
 tree_owner_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 author_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK (tree_owner_user_id <> author_user_id)
);
CREATE INDEX shared_tree_contribution_author ON shared_tree_contributions(author_user_id);
