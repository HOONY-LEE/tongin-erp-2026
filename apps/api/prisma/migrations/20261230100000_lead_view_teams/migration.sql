-- 팀마다 볼 수 있는 접수: 기업이전팀·무브제·전속제휴는 자기 갈래만, 홈플래너는 자기한테 배정된 접수만
UPDATE "org_unit" SET "lead_view" = 'B2B' WHERE "type" <> 'BRANCH' AND "name" = '기업영업';
UPDATE "org_unit" SET "lead_view" = 'MOVEJE' WHERE "type" <> 'BRANCH' AND "name" = '무브제';
UPDATE "org_unit" SET "lead_view" = 'PARTNER' WHERE "type" <> 'BRANCH' AND "name" = '전속제휴';
UPDATE "org_unit" SET "lead_view" = 'PLANNER' WHERE "type" <> 'BRANCH' AND "name" = '홈플래너';
