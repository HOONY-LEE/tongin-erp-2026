-- '업무 흐름'은 이제 모두에게 필수가 아니다 — 팀·역할 구성에서 빼고 전체 메뉴·대표님 구성에만 남긴다(메뉴 관리에서 다시 넣을 수 있다)
UPDATE "menu_profile" mp
SET "layout" = jsonb_set(mp."layout"::jsonb, '{groups}',
      (SELECT jsonb_agg(CASE WHEN g.grp ? 'items' THEN jsonb_set(g.grp, '{items}', (g.grp->'items') - 'business-flow') ELSE g.grp END ORDER BY g.i)
       FROM jsonb_array_elements(mp."layout"::jsonb->'groups') WITH ORDINALITY g(grp, i))),
    "updated_at" = now()
WHERE mp."layout"::text LIKE '%"business-flow"%'
  AND NOT mp."is_default"
  AND mp."name" <> '대표님';
