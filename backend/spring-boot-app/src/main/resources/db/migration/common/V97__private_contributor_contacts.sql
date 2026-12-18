ALTER TABLE shared_tree_contributions ADD COLUMN private_phone TEXT;
ALTER TABLE shared_tree_contributions ADD COLUMN private_email TEXT;
ALTER TABLE shared_tree_contributions ADD COLUMN legacy_phone TEXT;
ALTER TABLE shared_tree_contributions ADD COLUMN legacy_email TEXT;

UPDATE shared_tree_contributions
SET legacy_phone = (SELECT contact_phone FROM relationships WHERE id = shared_tree_contributions.relationship_id),
    legacy_email = (SELECT contact_email FROM relationships WHERE id = shared_tree_contributions.relationship_id);

UPDATE relationships SET contact_phone = NULL, contact_email = NULL
WHERE id IN (SELECT relationship_id FROM shared_tree_contributions);
