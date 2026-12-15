/**
 * Holiday decorating (decorations mode in the 3D house, Search and List):
 *
 * 1. Tag kind `holiday`.
 * 2. Shared holiday tags (seed-data HOLIDAY_TAGS). A shared tag with the same slug that
 *    an admin already made is kept, and moved to the `holiday` kind if it was `other`.
 * 3. Keyword rules that suggest them on import (seed-data HOLIDAY_RULES), each added
 *    only if the same phrase → tag rule doesn't exist yet.
 *
 * Everything is additive and safe to re-run after an interrupted start.
 *
 * Rollback keeps every tag, link and rule: holiday-kind tags (seeded or made by
 * houses) become `other`, then the ENUM loses `holiday`. Re-applying moves the seeded
 * ones back.
 */
import { sql, type Kysely } from 'kysely';
import { HOLIDAY_RULES, HOLIDAY_TAGS } from '../seed-data.js';

const KINDS_BEFORE = "'task','skill','topic','trade','tools','other'";
const KINDS_AFTER = "'task','skill','topic','trade','tools','holiday','other'";

async function kindColumn(db: Kysely<unknown>): Promise<string> {
  const result = await sql<{ t: string }>`
    SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tags' AND COLUMN_NAME = 'kind'
  `.execute(db);
  return result.rows[0]?.t ?? '';
}

export async function up(db: Kysely<unknown>): Promise<void> {
  if (!(await kindColumn(db)).includes("'holiday'")) {
    await sql
      .raw(`ALTER TABLE tags MODIFY COLUMN kind ENUM(${KINDS_AFTER}) NOT NULL DEFAULT 'other'`)
      .execute(db);
  }
  await db.transaction().execute(async (trx) => {
    for (const tag of HOLIDAY_TAGS) {
      await sql`
        INSERT INTO tags (house_id, slug, name, kind)
        VALUES (NULL, ${tag.slug}, ${tag.name}, ${tag.kind}) AS incoming
        ON DUPLICATE KEY UPDATE kind = IF(tags.kind = 'other', incoming.kind, tags.kind)
      `.execute(trx);
    }
    for (const rule of HOLIDAY_RULES) {
      await sql`
        INSERT INTO keyword_rules (phrase, tag_id)
        SELECT ${rule.phrase}, t.id FROM tags t
        WHERE t.slug = ${rule.tag} AND t.house_id IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM keyword_rules r WHERE r.phrase = ${rule.phrase} AND r.tag_id = t.id
          )
      `.execute(trx);
    }
  });
}

export async function down(db: Kysely<unknown>): Promise<void> {
  if ((await kindColumn(db)).includes("'holiday'")) {
    await sql`UPDATE tags SET kind = 'other' WHERE kind = 'holiday'`.execute(db);
    await sql
      .raw(`ALTER TABLE tags MODIFY COLUMN kind ENUM(${KINDS_BEFORE}) NOT NULL DEFAULT 'other'`)
      .execute(db);
  }
}
