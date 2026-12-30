-- 제휴·전속 쪽 팀(무브제·전속제휴)은 제휴·전속·기업이전·무브제 접수만 본다
ALTER TABLE "org_unit" ADD COLUMN "lead_view" TEXT;
UPDATE "org_unit" SET "lead_view" = 'PARTNER' WHERE "type" <> 'BRANCH' AND "name" IN ('무브제', '전속제휴');

-- 옛 CS 접수의 담당 이름으로 가른 갈래 — 새로 옮겨 오는 옛 접수도 트리거가 채운다
ALTER TABLE "lead" ADD COLUMN "desk_kind" TEXT;
CREATE FUNCTION lead_desk_kind(n text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN n LIKE '%무브제%' THEN 'MOVEJE'
    WHEN n LIKE '%기업이전%' THEN 'B2B'
    WHEN n ~ '제휴|전속' AND n <> '테스트전속' THEN 'ALLY'
  END $$;
CREATE FUNCTION lead_set_desk_kind() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.desk_kind := lead_desk_kind(NEW.attributes #>> '{legacy,beNm}');
  RETURN NEW;
END $$;
CREATE TRIGGER lead_desk_kind_trg BEFORE INSERT OR UPDATE OF attributes ON "lead"
  FOR EACH ROW EXECUTE FUNCTION lead_set_desk_kind();
UPDATE "lead" SET "desk_kind" = lead_desk_kind(attributes #>> '{legacy,beNm}')
WHERE lead_desk_kind(attributes #>> '{legacy,beNm}') IS NOT NULL;
CREATE INDEX "lead_desk_kind_idx" ON "lead"("desk_kind");
