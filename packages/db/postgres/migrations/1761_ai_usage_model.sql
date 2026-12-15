-- Usage per model (stage 71 step 2): with no AI gateway to report spend, Settings → AI prices each
-- day's tokens from the model catalogue, so a row counts one model, not only its provider. Rows from
-- before carry no model ('') and are counted with no price.
ALTER TABLE core_ai_usage ADD COLUMN model text COLLATE "C" NOT NULL DEFAULT '';
ALTER TABLE core_ai_usage DROP CONSTRAINT core_ai_usage_pkey;
ALTER TABLE core_ai_usage ADD PRIMARY KEY (day, role, provider, model);
