-- 지점 ID — 옛 CS 코드(BE0049 등)를 지점 코드로 쓰던 것을 새 번호(ORG-0002…)로 바꾸고, 옛 코드는 legacy_code에 보관한다.
-- 번호는 옛 지점 번호(가맹 정보 메모의 TI-024 등) 순, 없으면 이름 순. 지점 연락처 칸도 새로 둔다.
ALTER TABLE "org_unit" ADD COLUMN "legacy_code" TEXT;
ALTER TABLE "org_unit" ADD COLUMN "phone" TEXT;
CREATE INDEX "org_unit_legacy_code_idx" ON "org_unit"("legacy_code");

WITH base AS (
  SELECT COALESCE(MAX(substring(code FROM '^ORG-([0-9]+)$')::int), 0) AS n FROM "org_unit"
), b AS (
  SELECT o.id, o.code,
         row_number() OVER (
           ORDER BY NULLIF(substring(f.memo FROM 'TI-?([0-9]+)'), '')::int NULLS LAST, o.name
         ) AS rn
  FROM "org_unit" o
  LEFT JOIN "franchise_info" f ON f.org_unit_id = o.id
  WHERE o.type = 'BRANCH' AND o.code ~ '^BE[0-9]+$'
)
UPDATE "org_unit" u
SET "legacy_code" = b.code,
    "code" = 'ORG-' || lpad((b.rn + base.n)::text, 4, '0')
FROM b, base
WHERE u.id = b.id;
