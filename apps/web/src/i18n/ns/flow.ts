// 이사 업무 흐름(알고리즘 흐름도) — 접수 경로 → 이사 구분 → 처리. 대표님 확인용
import { defineNs } from './define';

export default defineNs({
  ko: {
    title: '이사 업무 흐름',
    sub: '접수부터 끝까지 갈림길마다 질문으로 나눴어요. 고객 칩을 누르면 그 고객이 지나는 길을 차례로 보여 줘요.',
    personaLabel: '고객 예시',
    roles: '역할',
    questions: '확인할 질문',
    allQuestions: '전체 보기',
    pick: '흐름도의 단계를 누르면 설명이 나와요. 질문에 바로 답을 적을 수 있어요(칸에서 나가면 저장).',
    related: '이 단계에서 확인할 것',
    noQuestion: '이 단계는 따로 확인할 것이 없어요.',
    decision: '판단',
    endT: '끝',
    gotoT: '이동: {{v0}}',
    close: '닫기',
    prev: '이전 단계',
    next: '다음 단계',
    play: '재생',
    pause: '멈춤',
    replay: '처음부터',
    answerPh: '내 답을 적어 주세요 (다른 분 답은 위에 남아요)',
    answerSaved: '답을 저장했어요',
    answerDeleted: '답을 지웠어요',
    addAnswer: '답 달기',
    edited: '고침',
    answeredBy: '{{v0}} · {{v1}}',
    answeredN: '답 {{v0}} / {{v1}}',
    export: '답 내보내기',
    exported: '답을 복사하고 파일로 받았어요',
    exportHead: '[이사 업무 흐름 — 확인할 질문 답] {{v0}}',
    answersFile: '답',
    noAnswer: '(아직 답 없음)',
    sec: {
      intake: '접수 — 어디로 들어왔나',
      classify: '이사 구분 — 누가 어떻게 처리하나',
    },
    role: {
      customer: '고객',
      cs: '상담원',
      staff: '직원',
      director: '본부장',
      hqPlanner: '본사 플래너',
      branch: '가맹점',
      direct: '본사 직영팀',
      corp: '기업이전 담당',
      system: '시스템 자동',
    },
    roleDesc: {
      customer: '이사를 맡기는 고객',
      cs: '본사 콜센터 상담원. 전화를 받아 접수하고, 콜백 목록을 처리하고, 민원·요청 변경을 맡아요.',
      staff: '상담원 말고 직원이 직접 접수를 등록하는 경우(매장 방문, 지인 소개 등 자체접수).',
      director:
        '수도권 접수를 모두 직접 보고 출발지 주소로 정해요. 비싼 집이면 본사 플래너, 아니면 가맹점 순위대로 넘겨요. 지점장과 함께 이사일 마감을 걸어요.',
      hqPlanner: '본사 소속 방문 견적 직원. 주로 비싼 이사를 맡아요.',
      branch:
        '본사 프랜차이즈를 낸 개인사업자. 가맹 플래너가 방문 견적을 봐요. 매달 가맹상호이용료를 내고, 토스수수료·이사수수료는 본사 정산서를 받을 때 한 번에 내요.',
      direct: '본사가 가진 이사팀. 지점처럼 관리해서 직영팀이 한 이사에도 수수료가 생겨요.',
      corp: '기업이사를 맡는 본사 직원',
      system:
        '사람 없이 시스템이 처리하는 단계(홈페이지·AI 접수 등록, 주말 자동 배정, 지방 자동 토스). 이사 날짜가 마감된 지점은 건너뛰어요.',
    },
    b: {
      chat: '홈페이지 챗봇',
      submit: '접수하기 누름',
      leaveContact: '연락처만 남기고 나감',
      leaveAnon: '연락처 없이 나감',
      web: '홈페이지',
      ai: 'AI접수',
      phone: '전화상담',
      self: '자체접수',
      yes: '예',
      no: '아니오',
      aiEtc: '아니오 (기타)',
      personal: '개인 이사',
      alliance: '제휴',
      exclusive: '전속',
      corp: '기업이전',
      metro: '수도권',
      local: '지방',
      weekday: '평일',
      weekend: '주말',
      vip: '비싼 집 (VIP)',
      gen: '일반',
      toBranch: '가맹점',
      toDirect: '직영팀',
      accept: '받음',
      reject: '반려',
    },
    n: {
      chatTalk: {
        t: '홈페이지 챗봇과 대화',
        d: '고객이 홈페이지 챗봇에 자연어로 물어봐요. 대화는 오갈 때마다 CS Works에 바로 저장돼요. 가격·날짜를 물을 때 연락처와 개인정보 동의를 받아요.',
      },
      dChatDone: {
        t: '확인 카드에서 [접수하기]를 눌렀나?',
        d: '챗봇이 받은 내용(이름·연락처·날짜·주소)을 확인 카드로 보여 주고, 고객이 고친 뒤 [접수하기]를 눌러야 접수돼요.',
      },
      chatLead: {
        t: '접수 자동 생성 (챗봇)',
        d: '날짜·출발지가 있으면 바로 접수가 생기고 대화 내용이 접수 메모에 붙어요. 빠졌으면 콜백 목록으로 가요.',
      },
      gChat: { t: '이사 구분으로' },
      chatPend: {
        t: "30분 뒤 콜백 목록에 '챗봇' 칩으로",
        d: '연락처·동의까지 남기고 접수하지 않은 고객은 마지막 대화 30분 뒤 상담원 콜백 목록에 자동으로 올라가요. [챗봇 상담] 메뉴의 접수 전 탭에도 보여요.',
      },
      chatCb: {
        t: '상담원이 콜백 (챗봇 대화 보며)',
        d: '상담원이 그 고객의 챗봇 대화를 보고 전화해요. 전화가 오면 콘솔 이력에도 챗봇 대화가 떠요.',
      },
      gChatCb: { t: '상담원 접수 등록으로' },
      chatAnon: {
        t: '대화 기록만 남김',
        d: '연락처 없이 나간 대화는 [챗봇 상담] 메뉴의 대화만 탭에 남고, 90일 뒤 자동으로 지워져요.',
      },
      start: { t: '접수 시작' },
      dSource: {
        t: '접수 경로는?',
        d: '접수가 어디로 들어왔는지에 따라 길이 갈려요. 홈페이지·챗봇·AI접수는 상담원을 거치지 않고 바로 접수될 수 있어요.',
      },
      webForm: {
        t: '홈페이지에서 견적 신청',
        d: '고객이 홈페이지 견적 폼에 이사 날짜·주소를 적어 보내요.',
      },
      webLead: {
        t: '접수 자동 생성 (홈페이지)',
        d: '상담원 없이 바로 접수가 생겨요. 모두에게 전화하지는 않아요. 상담원이 접수 결과 링크를 문자로 보내 고객이 직접 고치게 하고, 고친 뒤에도 주소가 불분명하면 전화해요.',
      },
      aiCall: {
        t: 'AI 상담원이 전화 받음',
        d: '영업시간 외나 상담원이 없을 때 AI 상담원이 대표번호 전화를 받아요.',
      },
      dAiInfo: {
        t: '고객이 이사 날짜·주소를 말했나?',
        d: '고객이 음성으로 이사 날짜와 주소를 말하면 바로 접수돼요. 말하지 않거나 다른 문의면 기타로 남겨 상담원이 콜백해요.',
      },
      aiLead: {
        t: '접수 자동 생성 (AI접수)',
        d: 'AI가 알아들은 날짜·주소로 바로 접수가 생겨요. 이름이나 주소가 부정확하면 상담원이 전화해서 확인해요.',
      },
      aiCallback: {
        t: "콜백 목록에 'AI접수' 칩으로 남김",
        d: "날짜·주소를 못 받은 건은 콜백 목록에 'AI접수' 칩과 통화 요약을 붙여 남겨요. 콜백은 실시간으로 하고, 퇴근 뒤 들어온 건은 다음 날 출근하자마자 콜백해요.",
      },
      aiCb: {
        t: '상담원이 콜백',
        d: 'AI 통화 요약을 보고 상담원이 고객에게 다시 전화해요.',
      },
      phCall: { t: '고객이 대표번호로 전화', d: '영업시간에 고객이 본사 대표번호로 전화해요.' },
      dAgent: {
        t: '받을 수 있는 상담원이 있나?',
        d: '상담 가능하고 통화 중이 아닌 상담원 중 가장 오래 쉰 사람에게 자동으로 연결해요.',
      },
      csTalk: { t: '상담원 상담', d: '상담원이 이사 날짜·주소·짐 등을 물어봐요.' },
      csIntake: {
        t: '상담원이 접수 등록',
        d: '상담 화면에서 바로 접수를 등록해요. 접수 경로는 전화상담으로 남아요.',
      },
      phMissed: {
        t: '콜백 목록에 남김 + 부재 안내 문자',
        d: '아무도 받지 못한 전화는 콜백 목록에 남기고, 고객에게 곧 전화드린다는 문자를 보내요.',
      },
      phCb: { t: '상담원이 콜백', d: '상담을 마친 상담원이 콜백 목록에서 눌러 전화해요.' },
      selfReg: {
        t: '직원이 직접 접수 등록 (자체접수)',
        d: '매장 방문, 지인 소개, 제휴사 연락 등으로 직원이 시스템에 직접 접수를 등록해요.',
      },
      classify: {
        t: '이사 구분은?',
        d: '고객 유형으로 먼저 나눠요. 제휴·전속·기업이전이 아니면 개인 이사예요.',
      },
      dRegion: {
        t: '출발지가 수도권(서울·경기·인천)인가?',
        d: '수도권·지방은 언제나 출발지 주소 기준이에요.',
      },
      dWeekend: {
        t: '평일인가, 주말인가?',
        d: '평일에는 본부장이 직접 보고, 본부장이 없는 주말에는 시스템이 본사 플래너 순위대로 자동 배정해요.',
      },
      wkAuto: {
        t: '본사 플래너 순위대로 자동 배정',
        d: '주말에는 본사 플래너 순위대로 상담을 자동 배정해요. 1순위가 안 되면 2순위로 넘겨요.',
      },
      dVip: {
        t: '비싼 집(VIP)인가?',
        d: '정해진 기준은 없어요. 본부장이 출발지 주소를 보고 경험으로 판단해요.',
      },
      vipPlanner: {
        t: '본사 플래너에게 배정',
        d: '본부장이 [견적·작업 토스] 메뉴에서 본사 플래너에게 상담을 배정해요.',
      },
      vipVisit: {
        t: '방문 견적·계약',
        d: '본사 플래너가 방문해 견적을 내고 계약해요.',
      },
      vipDeposit: {
        t: '계약금 입금',
        d: '고객이 계약금을 본사 계좌로 입금해요.',
        m: '계약금 → 본사',
      },
      dWho: {
        t: '작업은 누가 하나?',
        d: '1순위 본사 직영팀, 2순위 작업이 우수한 가맹점이에요. 고객이 원하는 지점이 있으면 그 지점을 먼저 줘요.',
      },
      vipToss: {
        t: '가맹점에 작업 토스',
        d: '[견적·작업 토스]의 작업 토스로 넘겨요. 직영팀이 맨 위에 나오고, 그다음 가맹점이 이름순으로 나와요. 그 이사 날짜가 마감된 지점은 고를 수 없어요.',
      },
      vipFinish: {
        t: '가맹점이 이사 마무리',
        d: '넘겨받은 가맹점이 작업을 잡고 이사를 마무리해요. 잔금은 가맹점이 고객에게 직접 받아요.',
      },
      vipFee: {
        t: '이사수수료 정산',
        d: '가맹점이 본사에 이사수수료를 내요. CBM 단가(옵션 뺀 작업비 ÷ CBM)로 비율을 정해요: 3만~4만 원 15%, 4만~5만 원 18%, 5만~7만 원 20%, 7만 원 넘음 25%, 이사비 100만 원 미만은 10%. 본사가 미리 받은 계약금은 빼고 받아요.',
        m: '이사수수료 10~25% (계약금 빼고)',
      },
      vipDirect: {
        t: '본사 직영팀 이사',
        d: '본사 직영팀이 이사를 진행해요. 직영팀도 지점처럼 관리해서 이사수수료가 생겨요.',
      },
      genAssign: {
        t: '가맹점에 견적 토스',
        d: '본부장이 [견적·작업 토스]의 견적 토스로 가맹점 순위대로 넘겨요. 순위는 서울·분당은 동 단위, 그 밖은 시군구 단위로 정해요. 순위표는 가맹팀이 만들고 대표님께 보고한 뒤 써요. 마감된 지점은 고를 수 없어요.',
      },
      genBranch: {
        t: '가맹점이 상담·견적·계약·이사',
        d: '방문상담부터 이사까지 가맹점이 알아서 진행해요. 계약금도 잔금도 가맹점이 받아요.',
      },
      genFee: {
        t: '토스수수료 정산',
        d: '본사는 토스수수료만 받아요. 본사가 정산서를 보낼 때 가맹점이 한 번에 입금해요.',
        m: '토스수수료 (가맹점 → 본사)',
      },
      locToss: {
        t: '출발지 담당 가맹점에 견적 토스',
        d: '지방이면 상담 단계부터 출발지 담당 가맹점으로 바로 넘겨요. 그날 마감된 지점은 건너뛰어요. 토스수수료는 지역 등급(서울·수도권·광역시 등)에 따라 3만·3.5만·4만 원이고, 10억 원 넘는 아파트는 평수에 따라 3.5만~5만 원이에요.',
        m: '토스수수료 3~5만 원',
      },
      dReject: {
        t: '가맹점이 24시간 안에 반려했나?',
        d: '가맹점은 마감 등의 이유로 24시간 안에 반려할 수 있어요. 반려하면 토스수수료를 내지 않아요. 24시간이 지나면 반려할 수 없고, 토스수수료는 토스하는 순간 생겨요(계약 여부와 상관없음). 수도권 일반 건도 같아요.',
      },
      locRe: {
        t: '본사가 가까운 다른 지점에 다시 넘김',
        d: '반려 건은 본사에 돌아와요. [견적 토스하기]로 다시 넘겨요(본사 플래너 → 가맹점 → 거리순).',
      },
      locVisit: {
        t: '가맹점 방문상담·계약',
        d: '가맹점이 방문상담하고 계약해요. 계약금도 가맹점이 받아요.',
        m: '계약금 → 가맹점',
      },
      locMove: { t: '가맹점 이사 진행', d: '가맹점이 이사를 진행해요.' },
      locHappy: {
        t: '본사 해피콜',
        d: '작업이 끝나면 본사는 해피콜로 관리해요. AS·민원은 모두 가맹점이 처리해요. 본사로 들어오면 내용을 확인해 가맹점에 안내하고, 가맹점이 못 하면 본사가 고객과 가맹점 사이를 조율해요.',
      },
      alCond: {
        t: '제휴 조건 적용',
        d: '일반 이사와 똑같이 진행하되, 제휴 내용에 따라 할인·추가 상품 등 일부가 달라져요.',
      },
      alVisit: {
        t: '방문상담 (본사 플래너 또는 지역 가맹점)',
        d: '본사 플래너는 토스받은 건을 견적·계약해요. 지방 고객이면 그 지역 가맹점이 진행해요.',
      },
      alMove: { t: '가맹점 이사 진행', d: '이사는 가맹점이 진행해요.' },
      exCond: {
        t: '전속 조건 적용',
        d: '전속은 이사 금액 자체를 전속 계약사(회사)가 내요. 이사가 끝나고 1~2개월 안에 본사로 입금되면 수수료를 빼고 가맹점에 지급해요.',
      },
      exVisit: { t: '본사 플래너 방문상담', d: '방문상담은 본사 플래너가 해요.' },
      exMove: {
        t: '직영팀 또는 가맹점 이사 진행',
        d: '계약된 전속 건은 직영팀과 가맹점에 나눠 줘요. 어디로든 작업 토스할 수 있어요.',
      },
      coQuote: { t: '기업이전 담당 견적', d: '기업이사 담당 직원이 직접 견적을 내요.' },
      coMove: {
        t: '가맹점(특수사업부) 작업',
        d: '기업이전은 보통 가맹점(특수사업부)에 주고 수수료로 정산해요.',
      },
    },
    p: {
      chatSubmit: {
        t: '챗봇 · 접수하기 · 대구 출발',
        d: '홈페이지 챗봇과 대화하고 확인 카드에서 [접수하기]를 눌러 바로 접수. 지방이라 출발지 가맹점에 견적 토스, 가맹점이 받음.',
      },
      chatLeave: {
        t: '챗봇 · 연락처만 남기고 나감 · 수도권 일반',
        d: '견적이 궁금해 연락처는 남겼지만 접수하지 않고 나감. 30분 뒤 콜백 목록에 올라 상담원이 대화를 보고 전화해 접수, 일반 건이라 가맹점으로.',
      },
      chatAnon: {
        t: '챗봇 · 둘러보기만',
        d: '연락처 없이 몇 가지만 묻고 나간 고객. 대화 기록만 남고 90일 뒤 지워져요.',
      },
      missedVipDirect: {
        t: '전화 · 부재중 → 콜백 · 수도권 VIP · 직영팀',
        d: '상담원이 모두 통화 중이라 콜백 목록에. 콜백으로 접수, 본부장이 VIP로 보고 본사 플래너 방문, 계약 뒤 직영팀이 이사.',
      },
      phoneGen: {
        t: '전화 · 수도권 일반 (평일)',
        d: '평일 전화로 접수한 수도권 이사. 본부장이 일반 건으로 보고 가맹점 순위대로 견적 토스.',
      },
      aiLocalReject2: {
        t: 'AI접수 기타 → 콜백 · 지방 · 반려 2번',
        d: 'AI가 주소를 못 받아 콜백으로 접수. 지방 가맹점이 두 번 반려해 본사가 세 번째 가맹점에 넘겨 진행.',
      },
      webVip: {
        t: '홈페이지 · 강남 아파트 (VIP)',
        d: '홈페이지로 들어온 강남 아파트 이사. 평일이라 본부장이 VIP로 보고 본사 플래너에게 배정, 계약 뒤 가맹점에 작업 토스.',
      },
      aiEtcGen: {
        t: 'AI접수 · 주소 못 말함 · 수도권 일반',
        d: "밤에 AI 상담원이 받았지만 주소를 못 받아 'AI접수' 칩으로 콜백 목록에. 다음 날 상담원이 콜백해 접수, 일반 건이라 가맹점에 견적 토스.",
      },
      aiWeekend: {
        t: 'AI접수 · 주말 · 직영팀',
        d: 'AI접수로 날짜·주소까지 받아 바로 접수. 주말이라 본사 플래너 순위대로 자동 배정, 계약 뒤 직영팀이 이사.',
      },
      phoneLocal: {
        t: '전화 · 부산 출발 · 반려 1번',
        d: '전화 상담으로 접수한 지방 이사. 담당 가맹점이 반려해 본사가 다른 가맹점에 다시 넘기고, 두 번째 가맹점이 받아 진행.',
      },
      busyAlliance: {
        t: '전화 · 상담원 모두 통화 중 · 제휴',
        d: '상담원이 모두 통화 중이라 콜백 목록과 부재 문자. 콜백으로 접수한 제휴사 고객.',
      },
      selfExclusive: {
        t: '자체접수 · 전속 고객',
        d: '직원이 직접 등록한 전속업체 고객. 본사 플래너가 방문하고 직영팀이 이사.',
      },
      corpOffice: {
        t: '자체접수 · 기업 사무실 이전',
        d: '기업 담당 직원이 직접 등록한 사무실 이전.',
      },
    },
    q: {
      online:
        '홈페이지·AI접수로 바로 생긴 접수도 상담원이 한 번 전화해 내용을 확인하나요, 바로 다음 단계로 가나요?',
      aiCallback: "AI접수 '기타'로 남은 건은 언제까지 콜백해야 하나요? (다음 날 몇 시까지 등)",
      plannerPick:
        '주말 본사 플래너 순위는 지역별로 따로 있나요? 1순위 플래너 일정이 차 있으면 2순위로 넘기면 되나요?',
      directVsBranch: '계약된 VIP 건을 직영팀과 가맹점 중 어디에 줄지 기준이 있나요?',
      directTeam:
        '본사 직영팀(직영점)은 지점처럼 따로 관리하나요? 직영팀이 한 이사도 수수료를 계산하나요?',
      balance: '잔금은 가맹점이 고객에게 직접 받나요?',
      feeTable:
        '이사수수료 10~25%의 비율은 무엇으로 정하나요? 구간표(총 비용 ÷ CBM 등)를 받을 수 있을까요?',
      rankTimeout:
        '1순위 가맹점이 안 받으면 몇 시간 뒤 2순위로 넘어가나요? 순위표는 누가 관리하나요?',
      rankUnit: '순위는 어떤 지역 단위로 정하나요? (시·군·구, 동, 직접 정한 권역)',
      genDeposit: '수도권 일반 건 계약금도 가맹점이 직접 받나요?',
      genReject: '수도권 일반 건도 12시간 반려, 토스수수료 3~5만 원 규칙이 똑같나요?',
      tossFeeAmount: '토스수수료 3만 원과 5만 원은 무엇으로 갈리나요? (지역, 이사 규모, 금액 등)',
      rejectAfter:
        '12시간이 지나면 반려할 수 없나요? 방문 견적 뒤 계약이 안 되면 토스수수료는 내나요?',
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
    sub: 'Split by a question at every branch, from intake to the end. Click a customer chip to watch the path that customer takes.',
    personaLabel: 'Examples',
    roles: 'Roles',
    questions: 'Open questions',
    allQuestions: 'Show all',
    pick: 'Click a step for details. You can answer questions right here (saved when you leave the box).',
    related: 'To check at this step',
    noQuestion: 'Nothing to check at this step.',
    decision: 'Decision',
    endT: 'End',
    gotoT: 'Go to: {{v0}}',
    close: 'Close',
    prev: 'Previous step',
    next: 'Next step',
    play: 'Play',
    pause: 'Pause',
    replay: 'Replay',
    answerPh: 'Write the answer',
    answerSaved: 'Answer saved',
    answerDeleted: 'Answer deleted',
    addAnswer: 'Add answer',
    edited: 'edited',
    answeredBy: '{{v0}} · {{v1}}',
    answeredN: 'Answered {{v0}} / {{v1}}',
    export: 'Export answers',
    exported: 'Answers copied and downloaded',
    exportHead: '[Moving workflow — answers] {{v0}}',
    answersFile: 'answers',
    noAnswer: '(no answer yet)',
    sec: {
      intake: 'Intake — where did it come from',
      classify: 'Move type — who handles it and how',
    },
    role: {
      customer: 'Customer',
      cs: 'CS agent',
      staff: 'Staff',
      director: 'Division head',
      hqPlanner: 'HQ planner',
      branch: 'Franchise',
      direct: 'HQ direct team',
      corp: 'Corporate moves staff',
      system: 'System (auto)',
    },
    roleDesc: {
      customer: 'The customer who books the move',
      cs: 'HQ call-center agent. Takes calls, registers leads, works the callback list and handles complaints.',
      staff: 'A staff member registers the lead directly (walk-in, referral, etc.).',
      director:
        'Reviews every metro lead by origin address: expensive homes go to an HQ planner, others to franchises by ranking. Sets closures with branch managers.',
      hqPlanner: 'HQ visiting estimator, mostly for expensive moves.',
      branch:
        'Franchise owner. Pays a monthly fee, and referral/move commissions when HQ sends a settlement.',
      direct: 'HQ-owned moving team. Managed like a branch, so its moves also carry a fee.',
      corp: 'HQ staff for corporate moves',
      system:
        'Steps the system does on its own (web/AI lead creation, weekend auto-assignment, regional auto hand-off). Skips branches closed on the move date.',
    },
    b: {
      chat: 'Website chatbot',
      submit: 'Pressed Submit',
      leaveContact: 'Left phone only',
      leaveAnon: 'Left without phone',
      web: 'Website',
      ai: 'AI intake',
      phone: 'Phone',
      self: 'Staff-entered',
      yes: 'Yes',
      no: 'No',
      aiEtc: 'No (other)',
      personal: 'Personal',
      alliance: 'Partner',
      exclusive: 'Exclusive',
      corp: 'Corporate',
      metro: 'Metro',
      local: 'Regional',
      weekday: 'Weekday',
      weekend: 'Weekend',
      vip: 'Expensive (VIP)',
      gen: 'Standard',
      toBranch: 'Franchise',
      toDirect: 'Direct team',
      accept: 'Accepted',
      reject: 'Rejected',
    },
    n: {
      chatTalk: {
        t: 'Chat with the website chatbot',
        d: 'The customer asks the website chatbot in plain language. Every exchange is saved to CS Works. Phone and privacy consent are asked when they ask about price or date.',
      },
      dChatDone: {
        t: 'Did they press [Submit] on the confirm card?',
        d: 'The bot shows what it collected (name, phone, date, address) on a confirm card. The lead is created only when the customer presses [Submit].',
      },
      chatLead: {
        t: 'Lead created (chatbot)',
        d: 'With a date and origin a lead is created and the chat is attached to its memo. Otherwise it goes to the callback list.',
      },
      gChat: { t: 'To move type' },
      chatPend: {
        t: "Callback list with a 'Chatbot' chip after 30 min",
        d: 'Customers who left a phone and consent but did not submit go to the callback list 30 minutes after their last message.',
      },
      chatCb: {
        t: 'Agent calls back (reading the chat)',
        d: 'The agent reads the chatbot conversation before calling. Incoming calls also show it in the console history.',
      },
      gChatCb: { t: 'To agent registers lead' },
      chatAnon: {
        t: 'Keep chat log only',
        d: 'Chats without a phone stay in the Chat only tab and are deleted after 90 days.',
      },
      start: { t: 'Lead in' },
      dSource: {
        t: 'Which channel?',
        d: 'The path depends on where the lead came from. Website and AI intake can create leads without an agent.',
      },
      webForm: {
        t: 'Web estimate request',
        d: 'The customer submits the date and address on the website.',
      },
      webLead: {
        t: 'Lead created (website)',
        d: 'Created without an agent. Not every lead gets a call: an agent texts a link to the lead so the customer can fix it, and calls only if the address is still unclear.',
      },
      aiCall: {
        t: 'AI agent answers',
        d: 'Outside business hours or when no agent is free, the AI agent answers the main number.',
      },
      dAiInfo: {
        t: 'Did the customer say the date and address?',
        d: 'If they say both, a lead is created right away. Otherwise it is left as "other" for an agent to call back.',
      },
      aiLead: {
        t: 'Lead created (AI intake)',
        d: 'Created from the date and address the AI understood. If the name or address is wrong, an agent calls to check.',
      },
      aiCallback: {
        t: "Left in callbacks as 'AI intake'",
        d: 'Leads without a date or address go to the callback list with the call summary. Callbacks happen in real time; after-hours ones are called first thing next morning.',
      },
      aiCb: { t: 'Agent calls back', d: 'The agent reads the AI summary and calls the customer.' },
      phCall: { t: 'Customer calls the main number', d: 'During business hours.' },
      dAgent: {
        t: 'Is an agent available?',
        d: 'Routed to the available agent who has been idle longest.',
      },
      csTalk: { t: 'Agent consultation', d: 'The agent asks for the date, address and items.' },
      csIntake: {
        t: 'Agent registers the lead',
        d: 'Registered from the console; source is Phone.',
      },
      phMissed: {
        t: 'Callback list + missed-call SMS',
        d: 'Unanswered calls go to the callback list and the customer gets an SMS.',
      },
      phCb: { t: 'Agent calls back', d: 'An agent picks it from the callback list.' },
      selfReg: {
        t: 'Staff registers the lead',
        d: 'Walk-ins, referrals, partner contacts and so on are entered directly by staff.',
      },
      classify: {
        t: 'What type of move?',
        d: 'Split by customer type first. Anything not partner, exclusive or corporate is personal.',
      },
      dRegion: {
        t: 'Is the origin in the metro area?',
        d: 'Always decided by the origin address.',
      },
      dWeekend: {
        t: 'Weekday or weekend?',
        d: 'On weekdays the division head decides; on weekends the system assigns by HQ planner ranking.',
      },
      wkAuto: {
        t: 'Auto-assign by HQ planner rank',
        d: "On weekends consultations go to HQ planners by rank. If the 1st can't take it, it goes to the 2nd.",
      },
      dVip: {
        t: 'Expensive home (VIP)?',
        d: 'No fixed rule — the division head judges from the origin address.',
      },
      vipPlanner: { t: 'Assign to an HQ planner', d: 'Done in the Hand-offs menu.' },
      vipVisit: { t: 'Visit, estimate, contract', d: 'The HQ planner visits, quotes and signs.' },
      vipDeposit: {
        t: 'Deposit paid',
        d: 'The customer pays the deposit to HQ.',
        m: 'Deposit → HQ',
      },
      dWho: {
        t: 'Who does the move?',
        d: '1st the HQ direct team, 2nd a franchise with good work. If the customer asked for a branch, that branch comes first.',
      },
      vipToss: {
        t: 'Work hand-off to a franchise',
        d: "Use the work hand-off in [Estimate · work hand-off]. The direct team is listed first, then franchises by name. Branches closed on that date can't be picked.",
      },
      vipFinish: {
        t: 'Franchise finishes the move',
        d: 'The franchise schedules the job and finishes the move. The franchise collects the balance from the customer.',
      },
      vipFee: {
        t: 'Move commission settlement',
        d: 'The franchise pays HQ a move commission. The rate depends on the CBM unit price (work cost without options ÷ CBM): 30–40k won 15%, 40–50k 18%, 50–70k 20%, over 70k 25%; moves under 1M won 10%. The deposit HQ already took is subtracted.',
        m: 'Commission 10–25% (minus deposit)',
      },
      vipDirect: {
        t: 'HQ direct team moves',
        d: 'The HQ direct team does the move. It is managed like a branch, so a move commission applies.',
      },
      genAssign: {
        t: 'Estimate hand-off to a franchise',
        d: "The division head hands off to franchises by rank. Ranks are by dong in Seoul and Bundang, by si/gun/gu elsewhere. The franchise team writes the rank table and reports it to the CEO. Closed branches can't be picked.",
      },
      genBranch: {
        t: 'Franchise does everything',
        d: 'From the visit to the move. The franchise collects both the deposit and the balance.',
      },
      genFee: {
        t: 'Referral fee settlement',
        d: 'HQ only takes the referral fee, paid when HQ sends a settlement.',
        m: 'Referral fee (franchise → HQ)',
      },
      locToss: {
        t: 'Hand off to the origin franchise',
        d: 'Outside the capital area the lead goes straight to the origin franchise. Branches closed that day are skipped. The referral fee is 30k/35k/40k won by region grade (Seoul, capital area, metro cities…), and 35k–50k won by size for apartments over 1B won.',
        m: 'Referral fee ₩30–50k',
      },
      dReject: {
        t: 'Rejected within 24 hours?',
        d: "A franchise may reject within 24 hours (e.g. fully booked) and then pays no referral fee. After 24 hours it can't reject; the referral fee is charged at the hand-off, contract or not. Same for capital-area leads.",
      },
      locRe: {
        t: 'HQ re-assigns to a nearby branch',
        d: 'The lead returns to HQ, which hands it to a suggested nearby branch.',
      },
      locVisit: {
        t: 'Franchise visit and contract',
        d: 'The franchise also takes the deposit.',
        m: 'Deposit → franchise',
      },
      locMove: { t: 'Franchise does the move', d: 'The franchise does the move.' },
      locHappy: {
        t: 'HQ happy call',
        d: "After the move HQ follows up by happy call. All A/S and complaints are handled by the franchise; HQ guides the franchise and steps in to mediate if it can't.",
      },
      alCond: {
        t: 'Partner terms apply',
        d: 'Same as a normal move, with some differences (discounts, extras) by partner terms.',
      },
      alVisit: {
        t: 'Visit (HQ planner or local franchise)',
        d: 'HQ planners quote and contract handed-off leads. For customers outside the capital area the local franchise handles it.',
      },
      alMove: { t: 'Franchise does the move', d: 'A franchise does the move.' },
      exCond: {
        t: 'Exclusive terms apply',
        d: 'The partner company pays the move itself. After it pays HQ (1–2 months after the move), HQ pays the franchise minus the fee.',
      },
      exVisit: { t: 'HQ planner visit', d: 'An HQ planner does the visit.' },
      exMove: {
        t: 'Direct team or franchise moves',
        d: 'Contracted exclusive moves are shared between the direct team and franchises; a work hand-off can go anywhere.',
      },
      coQuote: { t: 'Corporate staff quotes', d: 'Corporate moves staff quote directly.' },
      coMove: {
        t: 'Franchise (special unit) does the work',
        d: 'Corporate moves usually go to a franchise (special business unit) and are settled by fee.',
      },
    },
    p: {
      chatSubmit: {
        t: 'Chatbot · Submit · from Daegu',
        d: 'Chats with the website bot and presses [Submit]. Regional, so it is handed to the local franchise, which accepts.',
      },
      chatLeave: {
        t: 'Chatbot · left phone only · metro standard',
        d: 'Left a phone but did not submit. 30 minutes later it reaches the callback list; an agent reads the chat, calls and registers it; standard, so to a franchise.',
      },
      chatAnon: {
        t: 'Chatbot · just browsing',
        d: 'Asked a few things and left without a phone. Only the chat log stays, deleted after 90 days.',
      },
      missedVipDirect: {
        t: 'Phone · missed → callback · metro VIP · direct team',
        d: 'All agents busy, so it goes to the callback list. Registered on callback; the division head marks VIP, an HQ planner visits, the direct team moves.',
      },
      phoneGen: {
        t: 'Phone · metro standard (weekday)',
        d: 'Weekday phone lead in the metro area; the division head sends it to a franchise by ranking.',
      },
      aiLocalReject2: {
        t: 'AI other → callback · regional · rejected twice',
        d: 'AI could not get the address, so it is registered on callback. Two regional franchises reject; HQ hands it to a third.',
      },
      webVip: {
        t: 'Website · Gangnam apartment (VIP)',
        d: 'Web lead, weekday: the division head marks it VIP, an HQ planner signs, then an work hand-off to a franchise.',
      },
      aiEtcGen: {
        t: 'AI intake · no address · metro standard',
        d: "AI answered at night but got no address, so it waits in the callback list with an 'AI intake' chip. An agent calls back and registers it; standard, so it goes to a franchise.",
      },
      aiWeekend: {
        t: 'AI intake · weekend · direct team',
        d: 'AI got the date and address, so the lead is created. Weekend auto-assignment to an HQ planner; the direct team moves.',
      },
      phoneLocal: {
        t: 'Phone · from Busan · rejected once',
        d: 'Regional lead: the first franchise rejects, HQ re-assigns, the second accepts.',
      },
      busyAlliance: {
        t: 'Phone · all agents busy · partner',
        d: 'All agents busy, so callback list and SMS; registered on callback, partner customer.',
      },
      selfExclusive: {
        t: 'Staff-entered · exclusive customer',
        d: 'HQ planner visits, direct team moves.',
      },
      corpOffice: { t: 'Staff-entered · office relocation', d: 'Corporate move entered by staff.' },
    },
    q: {
      online:
        'Do leads created directly from the website or AI intake still get a confirmation call from an agent?',
      aiCallback:
        "How soon must 'AI intake – other' callbacks be made? (e.g. by what time next day)",
      plannerPick:
        'Is the weekend HQ planner priority set per region? If the first planner is booked, do we go to the second?',
      directVsBranch:
        'Is there a rule for giving a contracted VIP job to the direct team vs a franchise?',
      directTeam:
        'Is the HQ direct team managed like a branch? Are commissions calculated for its moves too?',
      balance: 'Does the franchise collect the balance directly from the customer?',
      feeTable:
        'What sets the 10–25% commission rate? Can we get the table (e.g. total cost ÷ CBM)?',
      rankTimeout:
        'If the first-ranked franchise does not accept, after how many hours does it go to the second? Who maintains the ranking?',
      rankUnit: 'At what regional level is the ranking set? (district, neighbourhood, custom zone)',
      genDeposit: 'For standard metro moves, does the franchise collect the deposit directly?',
      genReject:
        'Do standard metro leads follow the same 12-hour rejection and ₩30–50k referral fee rule?',
      tossFeeAmount: 'What decides ₩30k vs ₩50k referral fee? (region, size, price…)',
      rejectAfter:
        'Is rejection impossible after 12 hours? If no contract after the visit, is the referral fee still due?',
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
    sub: '从受理到结束，每个分支都用问题区分。点击客户标签可按顺序查看该客户经过的路径。',
    personaLabel: '客户示例',
    roles: '角色',
    questions: '待确认问题',
    allQuestions: '查看全部',
    pick: '点击步骤查看说明。可直接在此回答问题(离开输入框即保存)。',
    related: '此步骤需确认',
    noQuestion: '此步骤无需另行确认。',
    decision: '判断',
    endT: '结束',
    gotoT: '转到：{{v0}}',
    close: '关闭',
    prev: '上一步',
    next: '下一步',
    play: '播放',
    pause: '暂停',
    replay: '从头开始',
    answerPh: '请填写答复',
    answerSaved: '已保存答复',
    answerDeleted: '已删除答复',
    addAnswer: '添加答复',
    edited: '已修改',
    answeredBy: '{{v0}} · {{v1}}',
    answeredN: '已答 {{v0}} / {{v1}}',
    export: '导出答复',
    exported: '已复制并下载答复',
    exportHead: '[搬家业务流程 — 问题答复] {{v0}}',
    answersFile: '答复',
    noAnswer: '(尚无答复)',
    sec: {
      intake: '受理 — 从哪里进来',
      classify: '搬家类型 — 由谁如何处理',
    },
    role: {
      customer: '客户',
      cs: '客服',
      staff: '员工',
      director: '本部长',
      hqPlanner: '总部规划师',
      branch: '加盟店',
      direct: '总部直营队',
      corp: '企业搬迁负责人',
      system: '系统自动',
    },
    roleDesc: {
      customer: '委托搬家的客户',
      cs: '总部呼叫中心客服。接电话登记受理，处理回拨列表和投诉。',
      staff: '由员工直接登记受理(到店、熟人介绍等)。',
      director: '亲自查看所有首都圈受理，按出发地决定交给总部规划师或按排名交给加盟店。',
      hqPlanner: '总部上门报价员，主要负责高价搬家。',
      branch: '加盟店业主。每月缴纳加盟费，转单费和佣金在总部发结算单时一次缴纳。',
      direct: '总部自有搬家队。按门店管理，直营队的搬家也产生手续费。',
      corp: '负责企业搬迁的总部员工',
      system:
        '系统自动处理的步骤(官网·AI受理登记、周末自动分配、地方自动转交)。跳过当天已截止的门店。',
    },
    b: {
      chat: '官网聊天机器人',
      submit: '点了受理',
      leaveContact: '只留联系方式离开',
      leaveAnon: '无联系方式离开',
      web: '官网',
      ai: 'AI受理',
      phone: '电话咨询',
      self: '自行受理',
      yes: '是',
      no: '否',
      aiEtc: '否(其他)',
      personal: '个人搬家',
      alliance: '合作',
      exclusive: '专属',
      corp: '企业搬迁',
      metro: '首都圈',
      local: '地方',
      weekday: '工作日',
      weekend: '周末',
      vip: '高价(VIP)',
      gen: '普通',
      toBranch: '加盟店',
      toDirect: '直营队',
      accept: '接受',
      reject: '退回',
    },
    n: {
      chatTalk: {
        t: '与官网聊天机器人对话',
        d: '客户用自然语言询问官网聊天机器人，每次对话都会保存到 CS Works。询问价格或日期时收集联系方式和个人信息同意。',
      },
      dChatDone: {
        t: '是否在确认卡上点了[受理]?',
        d: '机器人把收集的内容（姓名、电话、日期、地址）显示在确认卡上，客户点[受理]后才会受理。',
      },
      chatLead: {
        t: '自动生成受理（聊天机器人）',
        d: '有日期和出发地就直接受理，对话附在受理备注里；缺少则进入回电列表。',
      },
      gChat: { t: '前往搬家分类' },
      chatPend: {
        t: "30分钟后以'聊天机器人'标签进入回电列表",
        d: '留下联系方式和同意但未受理的客户，最后一条消息30分钟后自动进入客服回电列表。',
      },
      chatCb: {
        t: '客服回电（查看聊天记录）',
        d: '客服先查看该客户的聊天记录再打电话。来电时控制台记录里也会显示。',
      },
      gChatCb: { t: '前往客服登记受理' },
      chatAnon: {
        t: '只保留对话记录',
        d: '没有联系方式的对话保留在"仅对话"标签，90天后自动删除。',
      },
      start: { t: '受理开始' },
      dSource: {
        t: '受理渠道是？',
        d: '按受理来源分路。官网和AI受理可不经客服直接受理。',
      },
      webForm: { t: '官网报价申请', d: '客户在官网填写搬家日期和地址。' },
      webLead: {
        t: '自动生成受理(官网)',
        d: '无需客服直接生成。并非每单都打电话：客服用短信发送受理结果链接让客户自行修改，修改后地址仍不清楚才打电话。',
      },
      aiCall: { t: 'AI客服接听', d: '非营业时间或无客服时由AI客服接听代表号码。' },
      dAiInfo: {
        t: '客户说出了日期和地址吗？',
        d: '说出则直接受理；否则作为“其他”留给客服回拨。',
      },
      aiLead: {
        t: '自动生成受理(AI受理)',
        d: '用AI识别的日期和地址直接受理。姓名或地址不准确时客服打电话确认。',
      },
      aiCallback: {
        t: '以“AI受理”标签留在回拨列表',
        d: '未获得日期·地址的单留在回拨列表并附通话摘要。回拨实时进行，下班后进来的单次日上班后立即回拨。',
      },
      aiCb: { t: '客服回拨', d: '客服查看AI摘要后回拨客户。' },
      phCall: { t: '客户拨打代表号码', d: '营业时间内来电。' },
      dAgent: { t: '有可接听的客服吗？', d: '自动转给空闲时间最长的客服。' },
      csTalk: { t: '客服咨询', d: '客服询问日期、地址和物品。' },
      csIntake: { t: '客服登记受理', d: '在咨询界面直接登记，来源为电话咨询。' },
      phMissed: { t: '留在回拨列表+未接短信', d: '无人接听的来电进入回拨列表并发短信。' },
      phCb: { t: '客服回拨', d: '客服从回拨列表拨打。' },
      selfReg: { t: '员工直接登记(自行受理)', d: '到店、熟人介绍、合作方联系等由员工直接登记。' },
      classify: { t: '搬家类型是？', d: '先按客户类型区分，非合作·专属·企业即为个人搬家。' },
      dRegion: { t: '出发地在首都圈吗？', d: '始终按出发地判断。' },
      dWeekend: {
        t: '工作日还是周末？',
        d: '工作日由本部长判断，周末由系统按总部规划师排名自动分配。',
      },
      wkAuto: {
        t: '按总部规划师排名自动分配',
        d: '周末按总部规划师排名自动分配咨询。第1名不行就转给第2名。',
      },
      dVip: { t: '是高价住宅(VIP)吗？', d: '无固定标准，本部长凭出发地经验判断。' },
      vipPlanner: { t: '分配给总部规划师', d: '在“报价·作业转交”菜单中分配。' },
      vipVisit: { t: '上门报价·签约', d: '总部规划师上门报价并签约。' },
      vipDeposit: { t: '支付定金', d: '客户把定金付到总部账户。', m: '定金 → 总部' },
      dWho: {
        t: '由谁搬家？',
        d: '第1优先总部直营队，第2优先作业优秀的加盟店。客户指定门店时优先给该门店。',
      },
      vipToss: {
        t: '作业转交给加盟店',
        d: '用[报价·作业转交]的作业转交。直营队排在最前，其后为按名称排序的加盟店。该日已截止的门店不可选。',
      },
      vipFinish: {
        t: '加盟店完成搬家',
        d: '接手的加盟店安排作业并完成搬家。尾款由加盟店直接向客户收取。',
      },
      vipFee: {
        t: '搬家手续费结算',
        d: '加盟店向总部支付搬家手续费。按CBM单价(不含选项的作业费÷CBM)定比例：3万~4万韩元15%，4万~5万18%，5万~7万20%，超过7万25%；搬家费不足100万韩元10%。扣除总部已收的定金。',
        m: '搬家手续费10~25%(扣定金)',
      },
      vipDirect: {
        t: '总部直营队搬家',
        d: '由总部直营队搬家。直营队也按门店管理，产生搬家手续费。',
      },
      genAssign: {
        t: '报价转交给加盟店',
        d: '本部长按加盟店排名转交。首尔·盆唐按洞，其他地区按市郡区定排名。排名表由加盟组制定并向代表报告后使用。已截止门店不可选。',
      },
      genBranch: {
        t: '加盟店全程负责',
        d: '从上门咨询到搬家由加盟店负责。定金和尾款都由加盟店收取。',
      },
      genFee: {
        t: '转单费结算',
        d: '总部只收转单费，发结算单时一次缴纳。',
        m: '转单费(加盟店→总部)',
      },
      locToss: {
        t: '转交给出发地加盟店',
        d: '非首都圈从咨询阶段直接转给出发地加盟店，当天已截止的门店跳过。转单费按地区等级(首尔·首都圈·广域市等)为3万·3.5万·4万韩元，10亿韩元以上公寓按面积为3.5万~5万韩元。',
        m: '转单费3~5万韩元',
      },
      dReject: {
        t: '加盟店24小时内退回了吗？',
        d: '加盟店可因截止等原因在24小时内退回，退回则不付转单费。超过24小时不能退回；转单费在转交时即产生(与是否签约无关)。首都圈一般单也相同。',
      },
      locRe: { t: '总部重新转给附近门店', d: '退回单回到总部，按推荐的附近门店重新转交。' },
      locVisit: { t: '加盟店上门咨询·签约', d: '定金也由加盟店收取。', m: '定金 → 加盟店' },
      locMove: { t: '加盟店搬家', d: '由加盟店搬家。' },
      locHappy: {
        t: '总部回访',
        d: '作业结束后总部做回访。售后·投诉全部由加盟店处理；总部接到后确认并通知加盟店，加盟店处理不了时由总部协调。',
      },
      alCond: { t: '适用合作条件', d: '与一般搬家相同，按合作内容部分不同(折扣·附加商品等)。' },
      alVisit: {
        t: '上门咨询(总部规划师或当地加盟店)',
        d: '总部规划师负责转交来的单的报价·签约。非首都圈客户由当地加盟店负责。',
      },
      alMove: { t: '加盟店搬家', d: '由加盟店搬家。' },
      exCond: {
        t: '适用专属条件',
        d: '专属搬家的费用由合作公司支付。搬家结束后1~2个月内汇入总部后，扣除手续费支付给加盟店。',
      },
      exVisit: { t: '总部规划师上门', d: '由总部规划师上门咨询。' },
      exMove: {
        t: '直营队或加盟店搬家',
        d: '签约的专属单分给直营队和加盟店，可以作业转交给任何一方。',
      },
      coQuote: { t: '企业搬迁负责人报价', d: '企业搬迁负责人直接报价。' },
      coMove: {
        t: '加盟店(特殊事业部)作业',
        d: '企业搬迁通常交给加盟店(特殊事业部)，按手续费结算。',
      },
    },
    p: {
      chatSubmit: {
        t: '聊天机器人 · 受理 · 大邱出发',
        d: '与官网机器人对话后点[受理]直接受理。属于地方，转给出发地加盟店，加盟店接受。',
      },
      chatLeave: {
        t: '聊天机器人 · 只留联系方式 · 首都圈一般',
        d: '留了电话但未受理。30分钟后进入回电列表，客服看聊天记录后回电受理，一般件转给加盟店。',
      },
      chatAnon: {
        t: '聊天机器人 · 只是看看',
        d: '问了几个问题没留电话就离开。只保留对话记录，90天后删除。',
      },
      missedVipDirect: {
        t: '电话 · 未接 → 回电 · 首都圈VIP · 直营队',
        d: '客服都在通话，进入回电列表。回电后受理，本部长判断为VIP，总部规划师上门，签约后直营队搬家。',
      },
      phoneGen: {
        t: '电话 · 首都圈一般（工作日）',
        d: '工作日电话受理的首都圈搬家，本部长按加盟店排名转交。',
      },
      aiLocalReject2: {
        t: 'AI其他 → 回电 · 地方 · 拒绝两次',
        d: 'AI没拿到地址，回电后受理。两家地方加盟店拒绝，总部转给第三家。',
      },
      webVip: {
        t: '官网 · 江南公寓(VIP)',
        d: '官网受理，工作日本部长判为VIP，总部规划师签约后作业转交给加盟店。',
      },
      aiEtcGen: {
        t: 'AI受理 · 未说地址 · 首都圈普通',
        d: '夜间AI接听但未获得地址，以“AI受理”标签进入回拨列表；次日客服回拨登记，普通单转给加盟店。',
      },
      aiWeekend: {
        t: 'AI受理 · 周末 · 直营队',
        d: 'AI获得日期地址直接受理，周末按规划师排名自动分配，签约后直营队搬家。',
      },
      phoneLocal: {
        t: '电话 · 釜山出发 · 退回1次',
        d: '地方单首家加盟店退回，总部重新转交，第二家接受。',
      },
      busyAlliance: {
        t: '电话 · 客服全忙 · 合作',
        d: '客服全忙进入回拨列表并发短信，回拨后登记的合作方客户。',
      },
      selfExclusive: { t: '自行受理 · 专属客户', d: '总部规划师上门，直营队搬家。' },
      corpOffice: { t: '自行受理 · 企业办公室搬迁', d: '员工直接登记的企业搬迁。' },
    },
    q: {
      online: '官网·AI受理直接生成的受理，客服还要再打电话确认吗？',
      aiCallback: '“AI受理-其他”的回拨要在多久内完成？(如次日几点前)',
      plannerPick: '周末总部规划师顺位是按地区分别设定吗？第1顺位规划师日程已满时转给第2顺位吗？',
      directVsBranch: '已签约VIP单交给直营队还是加盟店，有标准吗？',
      directTeam: '总部直营队是否像门店一样单独管理？直营队的搬家也计算佣金吗？',
      balance: '尾款由加盟店直接向客户收取吗？',
      feeTable: '10~25%的佣金比例由什么决定？能否提供区间表(总费用÷CBM等)？',
      rankTimeout: '第1顺位加盟店不接时，几小时后转给第2顺位？顺位表由谁管理？',
      rankUnit: '顺位按什么地区单位设定？(市·郡·区、洞、自定义区域)',
      genDeposit: '首都圈普通单的订金也由加盟店直接收取吗？',
      genReject: '首都圈普通单也适用12小时退回、3~5万韩元转单费规则吗？',
      tossFeeAmount: '转单费3万和5万韩元按什么区分？(地区、规模、金额等)',
      rejectAfter: '超过12小时就不能退回吗？上门报价后未签约也要付转单费吗？',
      complaint: '地方单的客户投诉由总部客服处理还是转给加盟店？',
      allianceRegion: '合作·专属客户在地方时，是总部规划师去还是当地加盟店？',
      allianceSettle: '与做合作搬家的加盟店如何结算？(像VIP一样收佣金？)',
      exclusiveOverflow: '直营队日程已满时，专属搬家能交给加盟店或外包吗？',
      corpPick: '企业搬迁作业交给直营队还是加盟店的标准和结算方式？',
    },
  },
});
