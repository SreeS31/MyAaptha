ALTER TABLE household_financial_plans ADD COLUMN client_request_id UUID;
CREATE UNIQUE INDEX household_plan_creation_request ON household_financial_plans(user_id, client_request_id);
