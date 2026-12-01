-- Registry migration 1590: a client's own name is the setting COS_CLIENT_NAME (stage 81 step 3,
-- ADR 1002), the name it had being COS_PRODUCT_LABEL (stage 66 step 9). Each client's row keeps its
-- value under the new name; a client with both keeps the new one.
UPDATE registry_settings
SET name = 'COS_CLIENT_NAME'
WHERE name = 'COS_PRODUCT_LABEL'
  AND NOT EXISTS (
    SELECT 1 FROM registry_settings AS named
    WHERE named.client = registry_settings.client AND named.name = 'COS_CLIENT_NAME'
  );
DELETE FROM registry_settings WHERE name = 'COS_PRODUCT_LABEL';
