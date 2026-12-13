-- 물품정보를 '방을 골라 추가하고 그 안에 물품을 넣는' 방식으로 바꾸며 방 종류(상품관리 › 방)를 정리한다.
-- 견적마다 안방·방1·거실·주방·화장실·현관이 기본으로 깔리고, 방은 몇 개든 더 넣을 수 있다(방2, 방3 …).
-- 관리자가 이미 이름을 바꾼 방은 건드리지 않는다(처음 넣은 이름 그대로일 때만 바꿈).

-- 건너방 → 방(여러 개 넣으면 방1·방2…), 건너방2~4는 같은 물품 목록이라 쓰지 않음
UPDATE room_template SET name = '방' WHERE code = 'BED1' AND name = '건너방';
UPDATE room_template SET is_active = false
  WHERE code IN ('BED2', 'BED3', 'BED4') AND name IN ('건너방2', '건너방3', '건너방4');
-- 화장실·현관·다용도실을 따로 두니 묶음 방은 '기타'로
UPDATE room_template SET name = '기타'
  WHERE code = 'ETC' AND name IN ('다용도실, 현관, 화장실', '다용도실·현관·화장실·창고');

INSERT INTO room_template (id, code, name, name_eng, extra_slots, sort_order, is_active)
VALUES
  (gen_random_uuid(), 'BATH', '화장실', 'BATHROOM', 2, 72, true),
  (gen_random_uuid(), 'ENTRY', '현관', 'ENTRANCE', 2, 74, true),
  (gen_random_uuid(), 'UTILITY', '다용도실', 'UTILITY ROOM', 2, 76, true)
ON CONFLICT DO NOTHING;

-- 방마다 추천 물품(사전에 있는 물품만)
INSERT INTO room_template_item (room_id, cbm_item_id, sort_order)
SELECT r.id, i.id, s.ord
FROM (VALUES
  ('BATH', '수납장', 10),
  ('BATH', '세탁기/건조기', 20),
  ('ENTRY', '신발류', 10),
  ('ENTRY', '수납장', 20),
  ('ENTRY', '자전거', 30),
  ('UTILITY', '세탁기/건조기', 10),
  ('UTILITY', '냉동고', 20),
  ('UTILITY', '쌀통', 30),
  ('UTILITY', 'BOX류', 40),
  ('UTILITY', '수납장', 50)
) AS s(code, item, ord)
JOIN room_template r ON r.code = s.code
JOIN cbm_item i ON i.name = s.item
ON CONFLICT DO NOTHING;
