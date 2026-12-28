-- 팀·역할별 기본 메뉴 다시 짜기 — 새로 생긴 메뉴(문자 내역·챗봇·마감·담당 영역·토스)를 하는 일에 맞는 묶음에 넣는다.
-- 개인 메뉴 설정과 권한은 건드리지 않는다. 새 구성(부동산사업부·통인에이치앤씨·현장 작업팀)은 그 조직·권한 그룹이 있을 때만 만든다.

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "approvals", "ceo-approvals", "notices", "calendar", "ai"]}, {"label": "이사 운영", "items": ["leads", "toss", "assign-rules", "closures", "territory", "support"]}, {"label": "입금·정산", "items": ["payments-confirm", "settlements", "billing"]}, {"label": "조직·관리", "items": ["branches", "org-mgmt", "accounts", "hr", "performance", "assets"]}, {"label": "내 업무", "items": ["tasks", "duties", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '전사 실적·결재·승인·조직을 한눈에 — 회장·대표이사·대표 직책', updated_at = now() WHERE name = '대표님';

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "정산·회계", "items": ["settlements", "payments-confirm", "billing", "materials"]}, {"label": "인사·총무", "items": ["hr", "performance", "attendance", "leave", "approvals", "assets", "spaces"]}, {"label": "이사 운영", "items": ["leads", "toss", "assign-rules", "closures", "territory", "branches"], "collapsed": true}, {"label": "기준정보·관리", "items": ["partner-mgmt", "org-mgmt", "accounts", "extensions", "menu-mgmt", "dashboard-admin"], "collapsed": true}, {"label": "내 업무", "items": ["duties", "drive", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '정산·미수금·청구·인사·총무(계약·자산)', updated_at = now() WHERE name = '경영관리팀';

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "고객 응대", "items": ["callcenter", "smsHistory", "chatbot", "leads", "support", "customers"]}, {"label": "배정·일정", "items": ["toss", "assign-rules", "closures", "territory", "calendar"]}, {"label": "입금·안내", "items": ["payments-confirm", "alliances", "campaigns"]}, {"label": "기준정보", "items": ["branches", "extensions", "product-mgmt", "partner-mgmt"], "collapsed": true}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '전화 상담·접수·문자·클레임/A/S·입금 확인', updated_at = now() WHERE name = '고객관리팀';

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "상담·견적", "items": ["leads", "calendar", "customers", "payments-confirm", "support"]}, {"label": "배정·제휴", "items": ["toss", "assign-rules", "closures", "alliances", "branches"]}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '방문 견적·상담·계약 — 접수와 일정 중심', updated_at = now() WHERE name = '홈플래너팀';

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "기업 영업", "items": ["partner-mgmt", "leads", "calendar", "customers", "payments-confirm", "support"]}, {"label": "참고", "items": ["alliances", "branches", "closures", "product-mgmt"], "collapsed": true}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '기업 이전 영업·견적·거래처', updated_at = now() WHERE name = '기업영업팀';

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "제휴·전속", "items": ["alliances", "partner-mgmt", "leads", "calendar", "customers", "payments-confirm", "support"]}, {"label": "참고", "items": ["campaigns", "branches", "closures"], "collapsed": true}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '무브제·전속제휴 — 제휴·전속 고객 이사', updated_at = now() WHERE name = '통인TF팀';

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "가맹", "items": ["branches", "territory", "closures", "materials", "settlements"]}, {"label": "현장·고객", "items": ["leads", "support", "calendar", "campaigns", "partner-mgmt"]}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '가맹점 관리·점검 기록·자재 발주·지점 정산·담당 영역', updated_at = now() WHERE name = '가맹팀';

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "마케팅·홍보", "items": ["campaigns", "alliances", "branches"]}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '마케팅 캠페인·홍보', updated_at = now() WHERE name = '마케팅팀';

UPDATE menu_profile SET layout = '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "디자인·홍보", "items": ["campaigns", "branches"]}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, description = '디자인·홍보물 요청 처리 — 팀 업무 중심', updated_at = now() WHERE name = '디자인팀';

WITH org AS (SELECT id FROM org_unit WHERE name = '부동산사업부' AND type <> 'BRANCH' LIMIT 1),
p AS (
  INSERT INTO menu_profile (id, name, description, layout, priority, is_default, is_active, updated_at)
  SELECT gen_random_uuid(), '부동산사업부', '부동산·공간 대관', '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "부동산·공간", "items": ["spaces", "partner-mgmt", "customers", "calendar"]}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, 50, false, true, now()
  FROM org WHERE NOT EXISTS (SELECT 1 FROM menu_profile WHERE name = '부동산사업부')
  RETURNING id
)
INSERT INTO menu_profile_target (id, profile_id, kind, target_id)
SELECT gen_random_uuid(), p.id, 'ORG', org.id FROM p, org;

WITH org AS (SELECT id FROM org_unit WHERE name = '통인에이치앤씨' AND type <> 'BRANCH' LIMIT 1),
p AS (
  INSERT INTO menu_profile (id, name, description, layout, priority, is_default, is_active, updated_at)
  SELECT gen_random_uuid(), '통인에이치앤씨', '자금·정산 확인', '{"groups": [{"label": "홈", "items": ["dashboard", "notices", "tasks", "ai"]}, {"label": "정산·회계", "items": ["payments-confirm", "settlements", "billing", "partner-mgmt"]}, {"label": "내 업무", "items": ["duties", "approvals", "leave", "attendance", "drive", "spaces", "knowledge", "business-flow"], "collapsed": true}]}'::jsonb, 50, false, true, now()
  FROM org WHERE NOT EXISTS (SELECT 1 FROM menu_profile WHERE name = '통인에이치앤씨')
  RETURNING id
)
INSERT INTO menu_profile_target (id, profile_id, kind, target_id)
SELECT gen_random_uuid(), p.id, 'ORG', org.id FROM p, org;

UPDATE menu_profile SET layout = '{"groups": [{"label": "운영", "items": ["dashboard", "leads", "calendar", "closures", "payments-confirm", "support"]}, {"label": "자재", "items": ["branches", "materials"]}, {"label": "본사 소통", "items": ["notices", "tasks", "business-flow", "ai"]}]}'::jsonb, description = '지점 계정 — 접수·일정·마감·입금·자재 발주', updated_at = now() WHERE name = '가맹점(지점)';

UPDATE menu_profile SET layout = '{"groups": [{"label": "운영", "items": ["dashboard", "ai", "callcenter", "smsHistory", "chatbot", "extensions", "leads", "toss", "assign-rules", "closures", "territory", "calendar", "payments-confirm", "support", "campaigns"]}, {"label": "내 업무", "items": ["notices", "tasks", "duties", "knowledge", "business-flow", "approvals", "drive", "spaces", "leave", "attendance"]}, {"label": "관리", "items": ["customers", "alliances", "product-mgmt", "partner-mgmt", "org-mgmt", "accounts", "menu-mgmt", "agent-builder", "ai-admin", "dev-tools", "dashboard-admin", "system-logs", "access-logs", "ceo-approvals"]}, {"label": "가맹", "items": ["branches", "materials"]}, {"label": "정산", "items": ["settlements", "billing", "hr", "performance", "assets"]}]}'::jsonb, updated_at = now() WHERE name = '기본(전체 메뉴)';

WITH r AS (SELECT id FROM role WHERE code IN ('FIELD', 'OUTSOURCE')),
p AS (
  INSERT INTO menu_profile (id, name, description, layout, priority, is_default, is_active, updated_at)
  SELECT gen_random_uuid(), '현장 작업팀', '작업팀·전속업체 — 일정과 본인 업무만(작업은 현장 앱에서)', '{"groups": [{"label": "현장", "items": ["calendar", "notices", "tasks"]}, {"label": "내 업무", "items": ["approvals", "leave", "attendance", "drive", "business-flow"]}]}'::jsonb, 60, false, true, now()
  WHERE EXISTS (SELECT 1 FROM r) AND NOT EXISTS (SELECT 1 FROM menu_profile WHERE name = '현장 작업팀')
  RETURNING id
)
INSERT INTO menu_profile_target (id, profile_id, kind, target_id)
SELECT gen_random_uuid(), p.id, 'ROLE', r.id FROM p, r;
