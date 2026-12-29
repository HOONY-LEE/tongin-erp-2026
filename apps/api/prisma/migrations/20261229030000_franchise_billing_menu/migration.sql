-- 가맹팀 기본 메뉴에 '청구·마진' 넣기 — 정산·미수금 바로 뒤. 이미 있으면 그대로 둔다.
UPDATE "menu_profile" mp
SET "layout" = jsonb_set(mp."layout"::jsonb, ARRAY['groups', (g.i - 1)::text, 'items'],
      (SELECT jsonb_agg(x.v ORDER BY x.o)
       FROM (SELECT e.v, e.n::numeric AS o FROM jsonb_array_elements(g.grp->'items') WITH ORDINALITY e(v, n)
             UNION ALL
             SELECT '"billing"'::jsonb, s.n + 0.5 FROM jsonb_array_elements(g.grp->'items') WITH ORDINALITY s(v, n)
             WHERE s.v = '"settlements"'::jsonb) x)),
    "description" = '가맹점 관리·점검 기록·자재 발주·지점 정산·청구·담당 영역',
    "updated_at" = now()
FROM (SELECT p."id", t.grp, t.i FROM "menu_profile" p,
        jsonb_array_elements(p."layout"::jsonb->'groups') WITH ORDINALITY t(grp, i)
      WHERE p."name" = '가맹팀') g
WHERE mp."id" = g."id"
  AND g.grp->'items' @> '["settlements"]'::jsonb
  AND mp."layout"::text NOT LIKE '%"billing"%';
