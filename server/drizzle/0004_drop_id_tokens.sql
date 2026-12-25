-- Google's ID tokens were stored in clear and never read. The server no longer keeps them (#98).
UPDATE "account" SET "id_token" = NULL WHERE "id_token" IS NOT NULL;
