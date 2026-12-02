// 이사 업무 흐름(흐름도) — 들은 내용을 정리한 초안. 대표님 확인용
import { defineNs } from './define';

export default defineNs({
  ko: {
    title: '이사 업무 흐름',
    sub: '대표님 확인을 반영했어요. 단계를 누르면 설명과 아직 확인할 질문이 나와요.',
    draft: '일부 확인됨',
    roles: '역할',
    questions: '확인할 질문',
    allQuestions: '전체 보기',
    pick: '흐름도에서 단계를 누르면 자세한 설명이 나와요.',
    related: '이 단계에서 확인할 것',
    noQuestion: '이 단계는 따로 확인할 것이 없어요.',
    money: '돈',
    role: {
      customer: '고객',
      cs: '상담원',
      director: '본부장',
      hqPlanner: '본사 플래너',
      branch: '가맹점',
      direct: '본사 직영팀',
      corp: '기업이전 담당',
      system: '시스템 자동',
    },
    roleDesc: {
      customer: '이사를 맡기는 고객',
      cs: '본사로 온 전화를 받는 콜센터 직원. 접수, 고객 민원, 요청 변경을 처리해요.',
      director:
        '수도권 접수를 모두 직접 보고, 출발지 주소로 비싼 이사(VIP)를 골라 본사 플래너에게 배정해요. 계약된 VIP 건은 직영팀·가맹점으로 넘겨요.',
      hqPlanner:
        '본사 소속 방문 견적 직원. 주로 비싼 이사를 맡고, 역량에 따라 이사 금액이 달라져요.',
      branch:
        '본사 프랜차이즈를 낸 개인사업자. 가맹 플래너가 방문 견적을 봐요. 본사에 가맹상호이용료(지점당 100~150만 원)·토스수수료·이사수수료를 내요.',
      direct: '본사가 가진 이사팀',
      corp: '기업이사를 맡는 본사 직원',
      system:
        '본부장이 없는 주말에 정해진 순위대로 자동 배정해요. 그 이사 날짜가 마감된 지점은 건너뛰어요.',
    },
    lane: {
      metro: '수도권',
      metroNote: '서울·경기·인천',
      vip: 'VIP',
      gen: '일반',
      local: '지방이사',
      localNote: '수도권 밖',
      alliance: '제휴이사',
      exclusive: '전속이사',
      corp: '기업이전',
    },
    s: {
      inquiry: { t: '고객 문의', d: '고객이 전화·홈페이지·앱으로 본사에 이사를 문의해요.', m: '' },
      intake: {
        t: '상담원 접수',
        d: '콜센터 상담원이 전화를 받아 시스템에 접수해요. 고객 민원이나 요청 변경도 상담원이 처리해요.',
        m: '',
      },
      classify: {
        t: '이사 구분',
        d: '출발지 주소(서울·경기·인천이면 수도권)와 고객 유형(제휴·전속·기업)을 보고 흐름을 나눠요. 수도권·지방은 언제나 출발지 기준이에요.',
        m: '',
      },
      director: {
        t: '본부장 판단: VIP / 일반',
        d: '수도권 접수는 자동 배정하지 않고 본부장이 모두 직접 봐요. 정해진 기준 없이 출발지 주소를 보고 비싼 아파트인지 경험으로 판단해 VIP를 골라요. 주말에는 본사 플래너 1·2·3순위대로 자동 배정해요.',
        m: '',
      },
      vipPlanner: {
        t: '본사 플래너 배정',
        d: '본부장이 본사 플래너에게 방문상담을 직접 배정해요. 주말에는 본사 플래너 순위대로 자동 배정해요.',
        m: '',
      },
      vipVisit: {
        t: '방문 견적·계약',
        d: '본사 플래너가 방문해 견적을 내요. 플래너 역량에 따라 받는 이사 금액이 커질 수 있어요.',
        m: '',
      },
      vipDeposit: {
        t: '계약금 입금',
        d: '고객이 계약금을 본사 계좌로 입금해요.',
        m: '계약금 → 본사',
      },
      vipToss: {
        t: '작업 토스',
        d: '계약된 VIP 건을 본사 직영팀이나 가맹점으로 넘겨요. 가맹점은 가맹점 1·2·3순위를 따르고, 그 이사 날짜가 마감된 지점은 건너뛰어요.',
        m: '',
      },
      vipFinish: {
        t: '가맹점 마무리',
        d: '넘겨받은 가맹점이 이사를 진행하고 나머지를 마무리해요.',
        m: '',
      },
      vipFee: {
        t: '이사수수료 정산',
        d: '가맹점이 본사에 이사수수료를 내요. 전체 이사비(계약금 포함)의 10~25%이고, 본사가 미리 받은 계약금은 빼고 받아요. 비율 기준표는 따로 받을 예정이에요.',
        m: '이사수수료 10~25% (계약금 빼고)',
      },
      genAssign: {
        t: '지역 가맹점 배정',
        d: 'VIP가 아닌 수도권 건은 가맹점에 넘겨요. 자동 배정할 때 그 이사 날짜가 마감된 지점은 건너뛰어요.',
        m: '',
      },
      genBranch: {
        t: '가맹점이 모두 진행',
        d: '방문상담, 견적, 계약, 이사까지 가맹점이 알아서 진행해요.',
        m: '',
      },
      genFee: {
        t: '토스수수료만',
        d: '본사는 토스수수료만 받아요. 가맹점별로 모아 정산서를 보내면 가맹점이 입금해요.',
        m: '토스수수료 (가맹점 → 본사)',
      },
      locToss: {
        t: '지역 가맹점에 바로 상담 토스',
        d: '서울·경기·인천 밖(출발지 기준)이면 상담 단계부터 출발지 담당 가맹점으로 바로 넘겨요. 그날 마감된 지점은 건너뛰어요.',
        m: '토스수수료 3~5만 원',
      },
      locReject: {
        t: '12시간 안에 반려 가능',
        d: '가맹점은 그 날짜가 마감됐다는 등의 이유로 12시간 안에 반려할 수 있어요. 반려하면 토스수수료를 내지 않고, 본사가 가장 가까운 다른 가맹점에 다시 넘겨요.',
        m: '',
      },
      locVisit: {
        t: '방문상담·계약',
        d: '가맹점이 방문상담하고 계약해요. 계약금도 가맹점이 받아요.',
        m: '계약금 → 가맹점',
      },
      locMove: { t: '이사 진행', d: '가맹점이 이사를 진행해요.', m: '' },
      locHappy: {
        t: '본사 해피콜',
        d: '작업이 끝나면 본사는 해피콜로만 관리해요. 토스수수료는 가맹점별로 모아 정산서로 청구해요.',
        m: '',
      },
      alCond: { t: '제휴 조건 적용', d: '제휴업체 조건에 따른 할인과 추가 상품이 있어요.', m: '' },
      alVisit: { t: '본사 플래너 방문상담', d: '방문상담은 본사 플래너가 해요.', m: '' },
      alMove: { t: '가맹점 이사 진행', d: '이사는 가맹점이 진행해요.', m: '' },
      exCond: { t: '전속 조건 적용', d: '전속업체 조건에 따른 할인과 추가 상품이 있어요.', m: '' },
      exVisit: { t: '본사 플래너 방문상담', d: '방문상담은 본사 플래너가 해요.', m: '' },
      exMove: { t: '본사 직영팀 이사 진행', d: '이사는 본사 직영팀이 진행해요.', m: '' },
      coQuote: { t: '기업이전 담당 견적', d: '기업이사 담당 직원이 직접 견적을 내요.', m: '' },
      coMove: { t: '직영팀 또는 가맹점 작업', d: '작업은 본사 직영팀이나 가맹점이 해요.', m: '' },
    },
    q: {
      online:
        '전화 말고 홈페이지·앱·제휴사로 들어온 접수도 같은 흐름인가요? 그때도 상담원이 먼저 확인하나요?',
      genFlow:
        '수도권 일반 건은 본부장이 본 뒤 상담 단계부터 가맹점에 넘기나요? 그때도 가맹점 1·2·3순위를 따르나요?',
      plannerPick:
        '주말 본사 플래너 순위는 지역별로 따로 있나요? 1순위 플래너 일정이 차 있으면 2순위로 넘기면 되나요?',
      directVsBranch: '계약된 VIP 건을 직영팀과 가맹점 중 어디에 줄지 기준이 있나요?',
      directTeam:
        '본사 직영팀(직영점)은 지점처럼 따로 관리하나요? 직영팀이 한 이사도 수수료를 계산하나요?',
      balance: '잔금은 가맹점이 고객에게 직접 받나요?',
      feeTable:
        '이사수수료 10~25%의 비율은 무엇으로 정하나요? 구간표(총 비용 ÷ CBM 등)를 받을 수 있을까요?',
      brandFee:
        '가맹상호이용료 100~150만 원은 매달 내나요? 토스수수료·이사수수료와 같은 정산서에 넣나요?',
      closureSoon:
        '자동 배정 때 “마감 예정” 지점도 건너뛰나요? 순위 안의 지점이 모두 마감이면 어떻게 하나요?',
      rankTimeout:
        '1순위 가맹점이 안 받으면 몇 시간 뒤 2순위로 넘어가나요? 순위표는 누가 관리하나요?',
      rankUnit: '순위는 어떤 지역 단위로 정하나요? (시·군·구, 동, 직접 정한 권역)',
      genDeposit: '수도권 일반 건 계약금도 가맹점이 직접 받나요?',
      genReject: '수도권 일반 건도 12시간 반려, 토스수수료 3~5만 원 규칙이 똑같나요?',
      tossFeeAmount: '토스수수료 3만 원과 5만 원은 무엇으로 갈리나요? (지역, 이사 규모, 금액 등)',
      rejectAfter:
        '12시간이 지나면 반려할 수 없나요? 방문 견적 뒤 계약이 안 되면 토스수수료는 내나요?',
      feeBilling: '정산서는 얼마마다 보내나요? (월 1회 등) 입금 기한이 있나요?',
      complaint: '지방 건에 고객 민원이 들어오면 본사 상담원이 처리하나요, 가맹점에 넘기나요?',
      allianceRegion:
        '제휴·전속 고객이 지방이면 본사 플래너가 지방까지 가나요, 지역 가맹점이 하나요?',
      allianceSettle: '제휴 이사를 한 가맹점과는 어떻게 정산하나요? (VIP처럼 이사수수료?)',
      exclusiveOverflow: '직영팀 일정이 꽉 차면 전속 이사를 가맹점이나 외주에 줄 수 있나요?',
      corpPick: '기업이전 작업을 직영팀과 가맹점 중 어디에 줄지 기준과 정산 방식은?',
    },
  },
  en: {
    title: 'Moving Workflow',
    sub: "Updated with the CEO's answers. Click a step to see its details and remaining questions.",
    draft: 'Partly confirmed',
    roles: 'Roles',
    questions: 'Open questions',
    allQuestions: 'Show all',
    pick: 'Click a step in the chart to see its details.',
    related: 'To confirm at this step',
    noQuestion: 'Nothing to confirm at this step.',
    money: 'Money',
    role: {
      customer: 'Customer',
      cs: 'CS agent',
      director: 'Division head',
      hqPlanner: 'HQ planner',
      branch: 'Franchise',
      direct: 'HQ direct team',
      corp: 'Corporate moves staff',
      system: 'System (auto)',
    },
    roleDesc: {
      customer: 'The customer who books the move',
      cs: 'Call-center staff who take calls to HQ. They register leads and handle complaints and change requests.',
      director:
        'Reviews every metro-area lead personally, picks high-value (VIP) moves by the origin address and assigns them to HQ planners, then hands contracted VIP jobs to the direct team or a franchise.',
      hqPlanner:
        'HQ staff who visit and quote, mostly for high-value moves. The price achieved depends on their skill.',
      branch:
        'A self-employed franchisee. Their own planner visits and quotes. Pays HQ a brand fee (₩1–1.5M per branch), referral fees and moving commissions.',
      direct: "HQ's own moving team",
      corp: 'HQ staff in charge of corporate moves',
      system:
        'Auto-assigns by the set priority on weekends when the division head is away. Skips branches closed on that move date.',
    },
    lane: {
      metro: 'Capital area',
      metroNote: 'Seoul · Gyeonggi · Incheon',
      vip: 'VIP',
      gen: 'Standard',
      local: 'Regional moves',
      localNote: 'Outside capital area',
      alliance: 'Partner moves',
      exclusive: 'Exclusive moves',
      corp: 'Corporate moves',
    },
    s: {
      inquiry: {
        t: 'Customer inquiry',
        d: 'The customer asks HQ about a move by phone, website or app.',
        m: '',
      },
      intake: {
        t: 'Agent registers lead',
        d: 'A call-center agent takes the call and registers it. Agents also handle complaints and change requests.',
        m: '',
      },
      classify: {
        t: 'Classify the move',
        d: 'Split by origin address (Seoul/Gyeonggi/Incheon = metro) and customer type (partner, exclusive, corporate). Metro vs regional is always decided by the origin.',
        m: '',
      },
      director: {
        t: 'Division head: VIP / standard',
        d: 'Metro leads are not auto-assigned: the division head reviews all of them. There is no fixed rule; from experience they judge by the origin address whether it is a luxury apartment and pick VIP moves. On weekends HQ planners are auto-assigned by priority 1·2·3.',
        m: '',
      },
      vipPlanner: {
        t: 'Assign HQ planner',
        d: 'The division head assigns the visit to an HQ planner. On weekends it follows the HQ planner priority list.',
        m: '',
      },
      vipVisit: {
        t: 'Visit, quote, contract',
        d: 'The HQ planner visits and quotes. A skilled planner can secure a higher price.',
        m: '',
      },
      vipDeposit: {
        t: 'Deposit paid',
        d: 'The customer pays the deposit into the HQ account.',
        m: 'Deposit → HQ',
      },
      vipToss: {
        t: 'Hand off the job',
        d: 'The contracted VIP job goes to the HQ direct team or a franchise. Franchises follow the franchise priority 1·2·3, skipping branches closed on that move date.',
        m: '',
      },
      vipFinish: {
        t: 'Franchise completes',
        d: 'The franchise carries out the move and handles the rest.',
        m: '',
      },
      vipFee: {
        t: 'Settle the commission',
        d: 'The franchise pays HQ a commission of 10–25% of the total moving price (deposit included), minus the deposit HQ already received. The rate table will come separately.',
        m: 'Commission 10–25% (minus deposit)',
      },
      genAssign: {
        t: 'Assign local franchise',
        d: 'Non-VIP metro leads go to a franchise. Auto-assignment skips branches closed on that move date.',
        m: '',
      },
      genBranch: {
        t: 'Franchise handles all',
        d: 'The franchise does the visit, quote, contract and move.',
        m: '',
      },
      genFee: {
        t: 'Referral fee only',
        d: 'HQ only takes the referral fee, collected per franchise on a settlement statement that the franchise then pays.',
        m: 'Referral fee (franchise → HQ)',
      },
      locToss: {
        t: 'Refer to local franchise',
        d: 'Outside Seoul/Gyeonggi/Incheon (by origin), the lead goes straight to the franchise covering the origin from the consultation stage. Branches closed that day are skipped.',
        m: 'Referral fee ₩30–50k',
      },
      locReject: {
        t: 'Can reject within 12 hours',
        d: 'The franchise may reject within 12 hours (e.g. the date is full). No referral fee is charged, and HQ re-assigns it to the nearest other franchise.',
        m: '',
      },
      locVisit: {
        t: 'Visit and contract',
        d: 'The franchise visits and signs the contract. The franchise also collects the deposit.',
        m: 'Deposit → franchise',
      },
      locMove: { t: 'Move', d: 'The franchise carries out the move.', m: '' },
      locHappy: {
        t: 'HQ happy call',
        d: 'After the job HQ only follows up with a happy call. Referral fees are billed per franchise on a settlement statement.',
        m: '',
      },
      alCond: {
        t: 'Apply partner terms',
        d: 'Discounts and extra products per the partner agreement.',
        m: '',
      },
      alVisit: { t: 'HQ planner visit', d: 'An HQ planner does the visit.', m: '' },
      alMove: { t: 'Franchise moves', d: 'A franchise carries out the move.', m: '' },
      exCond: {
        t: 'Apply exclusive terms',
        d: 'Discounts and extra products per the exclusive agreement.',
        m: '',
      },
      exVisit: { t: 'HQ planner visit', d: 'An HQ planner does the visit.', m: '' },
      exMove: { t: 'HQ direct team moves', d: "HQ's direct team carries out the move.", m: '' },
      coQuote: {
        t: 'Corporate quote',
        d: 'Staff in charge of corporate moves quote directly.',
        m: '',
      },
      coMove: {
        t: 'Direct team or franchise',
        d: 'The HQ direct team or a franchise does the work.',
        m: '',
      },
    },
    q: {
      online:
        'Do web, app and partner leads follow the same flow? Does a CS agent check them first too?',
      genFlow:
        'After the division head reviews them, do standard metro leads go to a franchise from the consultation stage? By franchise priority 1·2·3?',
      plannerPick:
        'Is the weekend HQ planner priority set per region? If the first planner is booked, do we go to the second?',
      directVsBranch:
        'Is there a rule for giving a contracted VIP job to the direct team vs a franchise?',
      directTeam:
        'Is the HQ direct team managed like a branch? Are commissions calculated for its moves too?',
      balance: 'Does the franchise collect the balance directly from the customer?',
      feeTable:
        'What sets the 10–25% commission rate? Can we get the table (e.g. total cost ÷ CBM)?',
      brandFee:
        'Is the ₩1–1.5M brand fee monthly? Is it on the same statement as referral fees and commissions?',
      closureSoon:
        'Should auto-assignment also skip branches marked "closing soon"? What if every ranked branch is closed?',
      rankTimeout:
        'If the first-ranked franchise does not accept, after how many hours does it go to the second? Who maintains the ranking?',
      rankUnit: 'At what regional level is the ranking set? (district, neighbourhood, custom zone)',
      genDeposit: 'For standard metro moves, does the franchise collect the deposit directly?',
      genReject:
        'Do standard metro leads follow the same 12-hour rejection and ₩30–50k referral fee rule?',
      tossFeeAmount: 'What decides ₩30k vs ₩50k referral fee? (region, size, price…)',
      rejectAfter:
        'Is rejection impossible after 12 hours? If no contract after the visit, is the referral fee still due?',
      feeBilling:
        'How often are settlement statements sent (e.g. monthly)? Is there a payment deadline?',
      complaint: 'For regional moves, does HQ CS handle complaints or pass them to the franchise?',
      allianceRegion:
        'If a partner/exclusive customer is outside the metro area, does an HQ planner travel or a local franchise visit?',
      allianceSettle:
        'How do we settle with the franchise that did a partner move? (Commission like VIP?)',
      exclusiveOverflow:
        'If the direct team is fully booked, can exclusive moves go to a franchise or subcontractor?',
      corpPick:
        'For corporate moves, how do we choose between the direct team and a franchise, and how is it settled?',
    },
  },
  zh: {
    title: '搬家业务流程',
    sub: '已反映代表的确认。点击步骤可查看说明和仍需确认的问题。',
    draft: '部分已确认',
    roles: '角色',
    questions: '待确认问题',
    allQuestions: '全部',
    pick: '点击流程图中的步骤查看详细说明。',
    related: '此步骤待确认',
    noQuestion: '此步骤无需确认。',
    money: '费用',
    role: {
      customer: '客户',
      cs: '客服',
      director: '本部长',
      hqPlanner: '总部规划师',
      branch: '加盟店',
      direct: '总部直营队',
      corp: '企业搬迁负责人',
      system: '系统自动',
    },
    roleDesc: {
      customer: '委托搬家的客户',
      cs: '接听总部来电的呼叫中心员工，负责登记、客户投诉和需求变更。',
      director:
        '亲自查看所有首都圈接单，根据出发地地址挑出高价(VIP)搬家分配给总部规划师，再把已签约的VIP单交给直营队或加盟店。',
      hqPlanner: '总部上门报价员工，主要负责高价搬家，金额取决于其能力。',
      branch:
        '开设总部加盟店的个体经营者，由加盟规划师上门报价。向总部缴纳加盟商号使用费(每店100~150万韩元)、转单费和搬家佣金。',
      direct: '总部自有搬家队',
      corp: '负责企业搬迁的总部员工',
      system: '本部长不在的周末按既定顺位自动分配，跳过当天已截止的门店。',
    },
    lane: {
      metro: '首都圈',
      metroNote: '首尔·京畿·仁川',
      vip: 'VIP',
      gen: '一般',
      local: '地方搬家',
      localNote: '首都圈以外',
      alliance: '合作搬家',
      exclusive: '专属搬家',
      corp: '企业搬迁',
    },
    s: {
      inquiry: { t: '客户咨询', d: '客户通过电话、网站或应用向总部咨询搬家。', m: '' },
      intake: {
        t: '客服登记',
        d: '呼叫中心客服接听并在系统中登记。客户投诉和需求变更也由客服处理。',
        m: '',
      },
      classify: {
        t: '搬家分类',
        d: '按出发地地址(首尔·京畿·仁川为首都圈)和客户类型(合作·专属·企业)分流。首都圈/地方一律以出发地为准。',
        m: '',
      },
      director: {
        t: '本部长判断：VIP / 普通',
        d: '首都圈接单不自动分配，由本部长全部亲自查看。没有固定标准，凭经验根据出发地地址判断是否高价公寓并挑出VIP。周末按总部规划师1·2·3顺位自动分配。',
        m: '',
      },
      vipPlanner: {
        t: '分配总部规划师',
        d: '本部长直接把上门咨询分配给总部规划师。周末按总部规划师顺位自动分配。',
        m: '',
      },
      vipVisit: { t: '上门报价·签约', d: '总部规划师上门报价，能力越强可收取的金额越高。', m: '' },
      vipDeposit: { t: '支付定金', d: '客户把定金汇入总部账户。', m: '定金 → 总部' },
      vipToss: {
        t: '转交作业',
        d: '已签约的VIP单交给总部直营队或加盟店。加盟店按1·2·3顺位，跳过该搬家日期已截止的门店。',
        m: '',
      },
      vipFinish: { t: '加盟店收尾', d: '接单的加盟店完成搬家及后续工作。', m: '' },
      vipFee: {
        t: '结算搬家佣金',
        d: '加盟店向总部支付佣金，为搬家总费用(含订金)的10~25%，扣除总部已收的订金。比例标准表另行提供。',
        m: '搬家佣金10~25%(扣除订金)',
      },
      genAssign: {
        t: '分配地区加盟店',
        d: '非VIP的首都圈单交给加盟店。自动分配时跳过该搬家日期已截止的门店。',
        m: '',
      },
      genBranch: { t: '加盟店全程负责', d: '上门咨询、报价、签约、搬家都由加盟店负责。', m: '' },
      genFee: {
        t: '只收转单费',
        d: '总部只收转单费，按加盟店汇总发结算单，由加盟店汇款。',
        m: '转单费(加盟店 → 总部)',
      },
      locToss: {
        t: '直接转给当地加盟店',
        d: '首都圈以外(以出发地为准)从咨询阶段起直接转给负责出发地的加盟店，跳过当天已截止的门店。',
        m: '转单费3~5万韩元',
      },
      locReject: {
        t: '12小时内可退回',
        d: '加盟店可因当天已满等原因在12小时内退回，不收转单费，由总部重新转给最近的其他加盟店。',
        m: '',
      },
      locVisit: {
        t: '上门咨询·签约',
        d: '加盟店上门咨询并签约，定金也由加盟店收取。',
        m: '定金 → 加盟店',
      },
      locMove: { t: '执行搬家', d: '加盟店执行搬家。', m: '' },
      locHappy: {
        t: '总部回访',
        d: '作业结束后总部只做回访。转单费按加盟店汇总以结算单收取。',
        m: '',
      },
      alCond: { t: '适用合作条件', d: '按合作企业条件提供折扣和附加商品。', m: '' },
      alVisit: { t: '总部规划师上门', d: '上门咨询由总部规划师负责。', m: '' },
      alMove: { t: '加盟店搬家', d: '搬家由加盟店执行。', m: '' },
      exCond: { t: '适用专属条件', d: '按专属企业条件提供折扣和附加商品。', m: '' },
      exVisit: { t: '总部规划师上门', d: '上门咨询由总部规划师负责。', m: '' },
      exMove: { t: '总部直营队搬家', d: '搬家由总部直营队执行。', m: '' },
      coQuote: { t: '企业搬迁报价', d: '企业搬家负责人直接报价。', m: '' },
      coMove: { t: '直营队或加盟店作业', d: '作业由总部直营队或加盟店执行。', m: '' },
    },
    q: {
      online: '官网·App·合作方的接单也走同样流程吗？也是客服先确认吗？',
      genFlow: '首都圈普通单由本部长查看后，是否从咨询阶段起交给加盟店？也按加盟店1·2·3顺位吗？',
      plannerPick: '周末总部规划师顺位是按地区分别设定吗？第1顺位规划师日程已满时转给第2顺位吗？',
      directVsBranch: '已签约VIP单交给直营队还是加盟店，有标准吗？',
      directTeam: '总部直营队是否像门店一样单独管理？直营队的搬家也计算佣金吗？',
      balance: '尾款由加盟店直接向客户收取吗？',
      feeTable: '10~25%的佣金比例由什么决定？能否提供区间表(总费用÷CBM等)？',
      brandFee: '100~150万韩元的加盟商号使用费是每月缴纳吗？和转单费·佣金放在同一张结算单吗？',
      closureSoon: '自动分配时"即将截止"的门店也跳过吗？顺位内门店全部截止时怎么办？',
      rankTimeout: '第1顺位加盟店不接时，几小时后转给第2顺位？顺位表由谁管理？',
      rankUnit: '顺位按什么地区单位设定？(市·郡·区、洞、自定义区域)',
      genDeposit: '首都圈普通单的订金也由加盟店直接收取吗？',
      genReject: '首都圈普通单也适用12小时退回、3~5万韩元转单费规则吗？',
      tossFeeAmount: '转单费3万和5万韩元按什么区分？(地区、规模、金额等)',
      rejectAfter: '超过12小时就不能退回吗？上门报价后未签约也要付转单费吗？',
      feeBilling: '结算单多久发一次(如每月一次)？有付款期限吗？',
      complaint: '地方单的客户投诉由总部客服处理还是转给加盟店？',
      allianceRegion: '合作·专属客户在地方时，是总部规划师去还是当地加盟店？',
      allianceSettle: '与做合作搬家的加盟店如何结算？(像VIP一样收佣金？)',
      exclusiveOverflow: '直营队日程已满时，专属搬家能交给加盟店或外包吗？',
      corpPick: '企业搬迁作业交给直营队还是加盟店的标准和结算方式？',
    },
  },
});
