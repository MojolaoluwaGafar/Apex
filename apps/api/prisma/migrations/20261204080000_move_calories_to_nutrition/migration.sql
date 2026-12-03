-- D24: Nutrition owns calories; the daily wellness log drops the field.
-- Calorie values are copied into each user's Nutrition area before the
-- column goes, so nothing is lost. Template values match areas.catalog.ts.

-- 1. Users with calorie data but no active Nutrition area get one, at the
--    end of their area list.
INSERT INTO "Area" ("id", "kind", "templateKey", "name", "icon", "color", "purpose", "position", "hidden", "userId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, 'CUSTOM', 'nutrition', 'Nutrition', 'leaf', '#65a30d', 'Eat well most days without obsessing',
       COALESCE((SELECT MAX(a."position") + 1 FROM "Area" a WHERE a."userId" = u."userId"), 0), false, u."userId", now(), now()
FROM (SELECT DISTINCT "userId" FROM "WellnessLog" WHERE "calories" IS NOT NULL) u
WHERE NOT EXISTS (
  SELECT 1 FROM "Area" a WHERE a."userId" = u."userId" AND a."templateKey" = 'nutrition' AND a."archivedAt" IS NULL
);

-- 2. Those new areas get the template's other metrics (only they have no
--    metric rows at all).
INSERT INTO "Metric" ("id", "name", "type", "unit", "direction", "combine", "targetValue", "targetPeriod", "position", "areaId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, t.name, t.type::"MetricType", t.unit, 'HIGHER_BETTER', 'SUM', t.target, t.period::"TargetPeriod", t.pos, a."id", now(), now()
FROM "Area" a
CROSS JOIN (VALUES
  ('Home-cooked meals',    'COUNT',  NULL, 10::float8, 'WEEK', 0),
  ('Fruit & veg portions', 'COUNT',  NULL, 5,          'DAY',  1),
  ('Water',                'NUMBER', 'L',  2,          'DAY',  2)
) AS t(name, type, unit, target, period, pos)
WHERE a."templateKey" = 'nutrition' AND a."archivedAt" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "Metric" m WHERE m."areaId" = a."id");

-- 3. Every active Nutrition area gets a Calories metric (kcal, summed per
--    day, no target), after its existing metrics.
INSERT INTO "Metric" ("id", "name", "type", "unit", "direction", "combine", "position", "areaId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, 'Calories', 'NUMBER', 'kcal', 'HIGHER_BETTER', 'SUM',
       COALESCE((SELECT MAX(m."position") + 1 FROM "Metric" m WHERE m."areaId" = a."id"), 0), a."id", now(), now()
FROM "Area" a
WHERE a."templateKey" = 'nutrition' AND a."archivedAt" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "Metric" m WHERE m."areaId" = a."id" AND m."name" = 'Calories' AND m."archivedAt" IS NULL);

-- 4. Copy each day's calories into the user's first active Nutrition area.
INSERT INTO "Entry" ("id", "date", "value", "note", "metricId", "userId", "createdAt")
SELECT gen_random_uuid()::text, w."date", w."calories", 'From the daily wellness log', target."metricId", w."userId", now()
FROM "WellnessLog" w
JOIN LATERAL (
  SELECT m."id" AS "metricId"
  FROM "Area" a JOIN "Metric" m ON m."areaId" = a."id"
  WHERE a."userId" = w."userId" AND a."templateKey" = 'nutrition' AND a."archivedAt" IS NULL
    AND m."name" = 'Calories' AND m."archivedAt" IS NULL
  ORDER BY a."position", a."createdAt", m."position"
  LIMIT 1
) target ON true
WHERE w."calories" IS NOT NULL;

-- 5. Only now drop the column.
ALTER TABLE "WellnessLog" DROP COLUMN "calories";
