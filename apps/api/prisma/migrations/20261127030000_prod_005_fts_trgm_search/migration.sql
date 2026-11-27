-- PROD-005: PostgreSQL pg_trgm extension and GIN full-text / trigram indexes
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Profile FTS & trigram indexes
CREATE INDEX IF NOT EXISTS "Profile_fts_idx"
  ON "Profile" USING GIN (
    to_tsvector('english', coalesce("displayName", '') || ' ' || coalesce("username", '') || ' ' || coalesce("headline", '') || ' ' || coalesce("bio", ''))
  );
CREATE INDEX IF NOT EXISTS "Profile_displayName_trgm_idx"
  ON "Profile" USING GIN ("displayName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Profile_username_trgm_idx"
  ON "Profile" USING GIN ("username" gin_trgm_ops);

-- Idea FTS & trigram indexes
CREATE INDEX IF NOT EXISTS "Idea_fts_idx"
  ON "Idea" USING GIN (
    to_tsvector('english', coalesce("title", '') || ' ' || coalesce("summary", ''))
  );
CREATE INDEX IF NOT EXISTS "Idea_title_trgm_idx"
  ON "Idea" USING GIN ("title" gin_trgm_ops);

-- Project FTS & trigram indexes (Project uses "name" and "description")
CREATE INDEX IF NOT EXISTS "Project_fts_idx"
  ON "Project" USING GIN (
    to_tsvector('english', coalesce("name", '') || ' ' || coalesce("description", ''))
  );
CREATE INDEX IF NOT EXISTS "Project_name_trgm_idx"
  ON "Project" USING GIN ("name" gin_trgm_ops);

-- Opportunity FTS & trigram indexes
CREATE INDEX IF NOT EXISTS "Opportunity_fts_idx"
  ON "Opportunity" USING GIN (
    to_tsvector('english', coalesce("title", '') || ' ' || coalesce("description", ''))
  );
CREATE INDEX IF NOT EXISTS "Opportunity_title_trgm_idx"
  ON "Opportunity" USING GIN ("title" gin_trgm_ops);

-- Organization FTS & trigram indexes
CREATE INDEX IF NOT EXISTS "Organization_fts_idx"
  ON "Organization" USING GIN (
    to_tsvector('english', coalesce("name", '') || ' ' || coalesce("description", ''))
  );
CREATE INDEX IF NOT EXISTS "Organization_name_trgm_idx"
  ON "Organization" USING GIN ("name" gin_trgm_ops);
