-- Patch for databases created from the original schema-v1.2.0.sql.
-- Renames comment.public_acess (misspelled) to comment.public_access, the name the
-- v1.2 standard documents. Safe to run more than once.

BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'comment' AND column_name = 'public_acess'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'comment' AND column_name = 'public_access'
  ) THEN
    ALTER TABLE "public"."comment" RENAME COLUMN "public_acess" TO "public_access";
  END IF;
END
$$;

COMMENT ON COLUMN "public"."comment"."public_access" IS 'Whether comment should be viewed by public';

COMMIT;
