// 이사 업무 흐름(흐름도) — 들은 내용을 정리한 초안. 대표님 확인용
import { defineNs } from './define';

export default defineNs({
  ko: {
    title: '이사 업무 흐름',
    sub: '들은 내용을 정리한 초안이에요. 단계를 누르면 설명과 확인할 질문이 나와요.',
    draft: '확인 전 초안',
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
        '비싼 이사(VIP)를 골라 본사 플래너에게 배정하고, 계약된 VIP 건을 직영팀·가맹점으로 넘겨요.',
      hqPlanner:
        '본사 소속 방문 견적 직원. 주로 비싼 이사를 맡고, 역량에 따라 이사 금액이 달라져요.',
      branch: '본사 프랜차이즈를 낸 개인사업자. 가맹 플래너가 직접 방문 견적을 봐요.',
      direct: '본사가 가진 이사팀',
      corp: '기업이사를 맡는 본사 직원',
      system: '본부장이 없는 주말 등에 정해진 순위대로 자동 배정',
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
        d: '출발지 주소와 고객 유형(제휴·전속·기업)을 보고 어느 흐름으로 갈지 나눠요.',
        m: '',
      },
      director: {
        t: '본부장 판단: VIP / 일반',
        d: '주소지(고가 아파트 등)를 보고 비싼 이사로 예상되면 VIP, 아니면 일반으로 나눠요. 본부장이 출근하지 않는 주말에는 시스템이 지역별 1·2·3순위대로 자동 배정해요.',
        m: '',
      },
      vipPlanner: {
        t: '본사 플래너 배정',
        d: '본부장이 실력 있는 본사 플래너에게 방문상담을 직접 배정해요.',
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
        d: '계약된 VIP 건을 본부장이 본사 직영팀 또는 가맹점으로 넘겨요.',
        m: '',
      },
      vipFinish: {
        t: '가맹점 마무리',
        d: '넘겨받은 가맹점이 이사를 진행하고 나머지를 마무리해요.',
        m: '',
      },
      vipFee: {
        t: '이사수수료 정산',
        d: '나중에 이사수수료를 정산해요. 총 비용을 물량(CBM)으로 나눈 값을 기준으로 10~25% 정도로 정해요.',
        m: '이사수수료 10~25%',
      },
      genAssign: {
        t: '지역 가맹점 자동 배정',
        d: 'VIP가 아닌 수도권 건은 지역별 1·2·3순위 가맹점에 자동으로 배정해요.',
        m: '',
      },
      genBranch: {
        t: '가맹점이 모두 진행',
        d: '방문상담, 견적, 계약, 이사까지 가맹점이 알아서 진행해요.',
        m: '',
      },
      genFee: {
        t: '토스수수료만',
        d: '지방이사와 같이 본사는 토스수수료만 받아요.',
        m: '토스수수료',
      },
      locToss: {
        t: '지역 가맹점에 바로 상담 토스',
        d: '서울·경기·인천이 아닌 곳은 주소지 담당 가맹점으로 상담·견적을 바로 넘겨요.',
        m: '토스수수료 3~5만 원',
      },
      locReject: {
        t: '12시간 안에 반려 가능',
        d: '가맹점은 견적 상담 전에 그 날짜가 마감됐다는 등의 이유로 12시간 안에 반려할 수 있어요. 반려하면 토스수수료를 내지 않아요.',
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
        d: '작업이 끝나면 본사는 해피콜로만 관리해요. 본사는 토스수수료 말고는 받는 돈이 없어요.',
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
      region:
        '수도권/지방은 출발지 기준인가요, 도착지 기준인가요? 수도권↔지방 이사는 어느 쪽으로 보나요?',
      classifyWho: 'VIP·일반 구분을 상담원이 먼저 표시하나요, 본부장님만 하나요?',
      vipCriteria:
        'VIP 기준이 무엇인가요? (특정 아파트·지역, 평수, 예상 금액 등) 기준이 정해져 있으면 시스템이 VIP 후보를 자동으로 표시할 수 있어요.',
      weekendRank:
        '주말 자동 배정의 1·2·3순위는 본사 플래너 순위인가요, 가맹점 순위인가요? 주말엔 VIP 판단 없이 모두 순위대로 가나요?',
      plannerPick:
        '본사 플래너를 고르는 기준(지역·실력·일정)이 있나요? 플래너 일정이 꽉 차면 어떻게 하나요?',
      vipDeposit:
        'VIP 건 계약금은 본사가 가진 채 가맹점에 넘기나요? 가맹점과 계약금은 어떻게 정산하나요? (잔금에서 빼기 등)',
      directVsBranch:
        '계약된 VIP 건을 직영팀에 줄지 가맹점에 줄지 기준이 있나요? 가맹점은 지역 순위대로 고르나요?',
      directTeam:
        '본사 직영팀(직영점)은 지점처럼 따로 관리하나요? 직영팀이 한 이사도 수수료를 계산하나요?',
      balance: '잔금은 가맹점이 고객에게 직접 받나요?',
      feeTable: '이사수수료 10~25%의 구간표(총 비용 ÷ CBM 값에 따른 비율)를 받을 수 있을까요?',
      feeDirection:
        '수수료는 누가 누구에게 내나요? (가맹점 → 본사 또는 본사 → 가맹점) 정산은 언제 하나요? (건별, 월말)',
      rankTimeout:
        '1순위 가맹점이 안 받으면 몇 시간 뒤 2순위로 넘어가나요? 순위표는 누가 관리하나요?',
      rankUnit: '순위는 어떤 지역 단위로 정하나요? (시·군·구, 동, 직접 정한 권역)',
      genDeposit: '수도권 일반 건 계약금도 가맹점이 직접 받나요?',
      genReject: '수도권 일반 건도 12시간 반려, 토스수수료 3~5만 원 규칙이 똑같나요?',
      tossFeeAmount: '토스수수료 3만 원과 5만 원은 무엇으로 갈리나요? (지역, 이사 규모, 금액 등)',
      rejectAfter:
        '12시간이 지나면 반려할 수 없나요? 방문 견적 뒤 계약이 안 되면 토스수수료는 내나요?',
      rejectNext: '반려된 건은 본사가 다음 순위 가맹점에 다시 넘기나요?',
      feeBilling: '토스수수료는 언제, 어떻게 받나요? (월말 합산 청구, 건별 입금 등)',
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
    sub: 'A draft of what we were told. Click a step to see its details and open questions.',
    draft: 'Draft — not yet confirmed',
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
        'Picks high-value (VIP) moves, assigns them to HQ planners, and hands contracted VIP jobs to the direct team or a franchise.',
      hqPlanner:
        'HQ staff who visit and quote, mostly for high-value moves. The price achieved depends on their skill.',
      branch: 'A sole proprietor running a franchise. Their planner visits and quotes directly.',
      direct: "HQ's own moving team",
      corp: 'HQ staff in charge of corporate moves',
      system: 'Auto-assigns by preset priority when the division head is off (weekends)',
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
        d: 'Route the lead by origin address and customer type (partner, exclusive, corporate).',
        m: '',
      },
      director: {
        t: 'Division head: VIP / standard',
        d: 'Looks at the address (e.g. luxury apartments): likely expensive moves become VIP, others standard. On weekends the system auto-assigns by regional priority 1·2·3.',
        m: '',
      },
      vipPlanner: {
        t: 'Assign HQ planner',
        d: 'The division head assigns a skilled HQ planner for the visit.',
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
        d: 'The division head hands the contracted VIP job to the direct team or a franchise.',
        m: '',
      },
      vipFinish: {
        t: 'Franchise completes',
        d: 'The franchise carries out the move and handles the rest.',
        m: '',
      },
      vipFee: {
        t: 'Moving fee settlement',
        d: 'The moving fee is settled later: about 10–25%, based on total cost divided by volume (CBM).',
        m: 'Moving fee 10–25%',
      },
      genAssign: {
        t: 'Auto-assign regional franchise',
        d: 'Non-VIP capital-area leads go to franchises by regional priority 1·2·3.',
        m: '',
      },
      genBranch: {
        t: 'Franchise handles all',
        d: 'The franchise does the visit, quote, contract and move.',
        m: '',
      },
      genFee: {
        t: 'Referral fee only',
        d: 'As with regional moves, HQ only takes the referral fee.',
        m: 'Referral fee',
      },
      locToss: {
        t: 'Refer to local franchise',
        d: 'Outside Seoul/Gyeonggi/Incheon, the lead goes straight to the franchise covering the address.',
        m: 'Referral fee ₩30–50k',
      },
      locReject: {
        t: 'Can reject within 12 h',
        d: 'Before quoting, the franchise can reject within 12 hours (e.g. that date is full). No referral fee when rejected.',
        m: '',
      },
      locVisit: {
        t: 'Visit and contract',
        d: 'The franchise visits and signs the contract. The franchise also collects the deposit.',
        m: 'Deposit → franchise',
      },
      locMove: { t: 'Move', d: 'The franchise carries out the move.', m: '' },
      locHappy: {
        t: 'HQ follow-up call',
        d: 'After the job HQ only makes a follow-up call. HQ earns nothing but the referral fee.',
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
        'Do leads from the website, app or partners follow the same flow? Does an agent check them first?',
      region:
        'Is capital/regional decided by origin or destination? How are capital↔regional moves treated?',
      classifyWho: 'Does the agent mark VIP/standard first, or only the division head?',
      vipCriteria:
        'What makes a move VIP? (specific complexes/areas, size, expected price) With fixed criteria the system can flag VIP candidates.',
      weekendRank:
        'Is the weekend priority 1·2·3 a ranking of HQ planners or franchises? On weekends does everything follow the ranking without a VIP check?',
      plannerPick:
        'How is the HQ planner chosen (area, skill, schedule)? What if their schedule is full?',
      vipDeposit:
        'Does HQ keep the VIP deposit when handing off? How is it settled with the franchise (e.g. deducted from the balance)?',
      directVsBranch:
        'How is it decided whether a VIP job goes to the direct team or a franchise? Is the franchise chosen by regional ranking?',
      directTeam:
        'Is the direct team managed like a branch? Is a fee calculated for its moves too?',
      balance: 'Does the franchise collect the balance from the customer directly?',
      feeTable: 'Can we get the 10–25% fee table (rate by total cost ÷ CBM)?',
      feeDirection:
        'Who pays whom (franchise → HQ or HQ → franchise)? When is it settled (per job, month-end)?',
      rankTimeout:
        'If the 1st-priority franchise does not accept, after how many hours does it go to the 2nd? Who maintains the ranking?',
      rankUnit: 'What area unit is the ranking set by? (district, neighborhood, custom zones)',
      genDeposit: 'For standard capital-area moves, does the franchise collect the deposit too?',
      genReject:
        'Do the 12-hour rejection and ₩30–50k referral fee rules also apply to standard capital-area moves?',
      tossFeeAmount: 'What decides ₩30k vs ₩50k referral fee? (area, move size, price)',
      rejectAfter:
        'Is rejection impossible after 12 hours? Is the fee charged if the visit does not lead to a contract?',
      rejectNext: 'Does HQ pass a rejected lead to the next-priority franchise?',
      feeBilling: 'When and how is the referral fee collected? (monthly invoice, per job)',
      complaint:
        'For regional moves, does an HQ agent handle complaints or pass them to the franchise?',
      allianceRegion:
        'If a partner/exclusive customer is outside the capital area, does an HQ planner travel or the local franchise handle it?',
      allianceSettle:
        'How is the franchise that did a partner move settled? (moving fee like VIP?)',
      exclusiveOverflow:
        'If the direct team is fully booked, can exclusive moves go to a franchise or subcontractor?',
      corpPick:
        'How is it decided whether corporate work goes to the direct team or a franchise, and how is it settled?',
    },
  },
  zh: {
    title: '搬家业务流程',
    sub: '根据听到的内容整理的草案。点击步骤可查看说明和待确认问题。',
    draft: '待确认草案',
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
      director: '挑选高价(VIP)搬家并分配给总部规划师，再把已签约的VIP单交给直营队或加盟店。',
      hqPlanner: '总部上门报价员工，主要负责高价搬家，金额取决于其能力。',
      branch: '开设总部加盟店的个体经营者，由加盟规划师直接上门报价。',
      direct: '总部自有搬家队',
      corp: '负责企业搬迁的总部员工',
      system: '本部长不在(周末)时按既定顺位自动分配',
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
      classify: { t: '搬家分类', d: '根据出发地址和客户类型(合作·专属·企业)决定流程。', m: '' },
      director: {
        t: '本部长判断：VIP / 一般',
        d: '根据地址(如高档公寓)预计高价的列为VIP，其余为一般。本部长周末不上班，系统按地区第1·2·3顺位自动分配。',
        m: '',
      },
      vipPlanner: {
        t: '分配总部规划师',
        d: '本部长直接把上门咨询分配给有实力的总部规划师。',
        m: '',
      },
      vipVisit: { t: '上门报价·签约', d: '总部规划师上门报价，能力越强可收取的金额越高。', m: '' },
      vipDeposit: { t: '支付定金', d: '客户把定金汇入总部账户。', m: '定金 → 总部' },
      vipToss: { t: '转交作业', d: '本部长把已签约的VIP单交给总部直营队或加盟店。', m: '' },
      vipFinish: { t: '加盟店收尾', d: '接单的加盟店完成搬家及后续工作。', m: '' },
      vipFee: {
        t: '搬家佣金结算',
        d: '之后结算搬家佣金，以总费用除以体积(CBM)为基准，约10~25%。',
        m: '搬家佣金 10~25%',
      },
      genAssign: {
        t: '自动分配地区加盟店',
        d: '非VIP的首都圈单按地区第1·2·3顺位自动分配给加盟店。',
        m: '',
      },
      genBranch: { t: '加盟店全程负责', d: '上门咨询、报价、签约、搬家都由加盟店负责。', m: '' },
      genFee: { t: '只收转介费', d: '与地方搬家相同，总部只收转介费。', m: '转介费' },
      locToss: {
        t: '直接转给当地加盟店',
        d: '首尔·京畿·仁川以外的地区直接转给负责该地址的加盟店。',
        m: '转介费 3~5万韩元',
      },
      locReject: {
        t: '12小时内可退回',
        d: '加盟店在报价前可因当天已满等原因在12小时内退回，退回则不收转介费。',
        m: '',
      },
      locVisit: {
        t: '上门咨询·签约',
        d: '加盟店上门咨询并签约，定金也由加盟店收取。',
        m: '定金 → 加盟店',
      },
      locMove: { t: '执行搬家', d: '加盟店执行搬家。', m: '' },
      locHappy: { t: '总部回访', d: '作业完成后总部只做回访。总部除转介费外不收其他费用。', m: '' },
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
      online: '网站、应用、合作方进来的单也走同样流程吗？也由客服先确认吗？',
      region: '首都圈/地方按出发地还是目的地判断？首都圈↔地方的搬家怎么算？',
      classifyWho: 'VIP/一般由客服先标记，还是只由本部长判断？',
      vipCriteria:
        'VIP的标准是什么？(特定小区·地区、面积、预计金额等) 有固定标准时系统可自动标记VIP候选。',
      weekendRank:
        '周末自动分配的第1·2·3顺位是总部规划师还是加盟店的顺位？周末是否不判断VIP全部按顺位？',
      plannerPick: '选择总部规划师的标准(地区·能力·日程)是什么？日程满了怎么办？',
      vipDeposit: 'VIP单的定金由总部保留后转交吗？与加盟店如何结算定金(从尾款扣除等)？',
      directVsBranch: '已签约的VIP单交给直营队还是加盟店的标准是什么？加盟店按地区顺位选吗？',
      directTeam: '总部直营队像分店一样单独管理吗？直营队的搬家也计算佣金吗？',
      balance: '尾款由加盟店直接向客户收取吗？',
      feeTable: '能否提供10~25%佣金的区间表(按总费用÷CBM的比例)？',
      feeDirection: '佣金由谁付给谁(加盟店→总部 或 总部→加盟店)？何时结算(逐单、月末)？',
      rankTimeout: '第1顺位加盟店不接单时，几小时后转给第2顺位？顺位表由谁管理？',
      rankUnit: '顺位按什么地区单位设定？(市郡区、洞、自定义区域)',
      genDeposit: '首都圈一般单的定金也由加盟店直接收取吗？',
      genReject: '首都圈一般单也适用12小时退回、转介费3~5万韩元的规则吗？',
      tossFeeAmount: '转介费3万和5万韩元按什么区分？(地区、规模、金额等)',
      rejectAfter: '超过12小时就不能退回吗？上门报价后未签约也收转介费吗？',
      rejectNext: '被退回的单由总部转给下一顺位加盟店吗？',
      feeBilling: '转介费何时、如何收取？(月末汇总、逐单汇款等)',
      complaint: '地方单的客户投诉由总部客服处理还是转给加盟店？',
      allianceRegion: '合作·专属客户在地方时，总部规划师会去地方吗，还是由当地加盟店负责？',
      allianceSettle: '与执行合作搬家的加盟店如何结算？(像VIP一样收搬家佣金？)',
      exclusiveOverflow: '直营队日程满时，专属搬家可以交给加盟店或外包吗？',
      corpPick: '企业搬迁作业交给直营队还是加盟店的标准及结算方式是什么？',
    },
  },
});
