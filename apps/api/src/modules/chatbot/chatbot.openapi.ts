/**
 * 홈페이지 챗봇 연동 명세(OpenAPI 3) — GET /api/public/chatbot/openapi.json, 보기 화면 /api/public/chatbot/docs.
 * 코드(chatbot.controller.ts)를 고치면 여기도 같이 고친다.
 */
const consent = {
  type: 'object',
  required: ['agreed'],
  description: '개인정보 수집·이용 동의. 연락처를 보낼 때 꼭 필요합니다.',
  properties: {
    agreed: { type: 'boolean', example: true },
    agreedAt: { type: 'string', format: 'date-time', example: '2026-12-10T09:30:00+09:00' },
    version: { type: 'string', description: '동의 문구 판(바뀌면 올려 주세요)', example: 'v1' },
  },
};
const error = {
  type: 'object',
  properties: {
    statusCode: { type: 'integer', example: 400 },
    message: { type: 'string', example: '연락처는 숫자 9~11자리로 보내 주세요.' },
  },
};

export const CHATBOT_OPENAPI = {
  openapi: '3.0.3',
  info: {
    title: '통인 CS Works — 홈페이지 챗봇 연동',
    version: '1.0.0',
    description: [
      '홈페이지 챗봇의 **대화 내역**과 **접수**를 통인 CS Works로 보냅니다.',
      '',
      '- 모든 요청은 **홈페이지 서버에서** 보내 주세요(브라우저 코드에 열쇠를 넣으면 안 됩니다).',
      '- 머리말 `X-Api-Key`에 받은 비밀 열쇠를 넣습니다.',
      '- 대화는 오갈 때마다(또는 몇 개씩 모아) 같은 `sessionId`로 보내면 이어 붙습니다. 같은 메시지 `id`는 한 번만 저장됩니다.',
      '- 요청 제한: IP당 1분에 300번(접수는 30번).',
      '- 시험 모드: 머리말 `X-Dry-Run: true`를 붙이면 검사만 하고 저장하지 않습니다.',
      '- 마지막 메시지 뒤 30분 동안 말이 없으면 대화가 끝난 것으로 봅니다. 연락처·동의를 받고 접수하지 않은 대화는 그때 상담원 콜백 목록에 올라갑니다.',
    ].join('\n'),
  },
  servers: [
    { url: 'https://3-35-185-107.sslip.io/api', description: '운영' },
    { url: 'http://localhost:3001/api', description: '개발(로컬)' },
  ],
  components: {
    parameters: {
      DryRun: {
        name: 'X-Dry-Run',
        in: 'header',
        required: false,
        schema: { type: 'string', enum: ['true'] },
        description: '시험 모드 — true면 검사만 하고 아무것도 저장하지 않습니다(개발 중에 쓰세요)',
      },
    },
    securitySchemes: { ApiKey: { type: 'apiKey', in: 'header', name: 'X-Api-Key' } },
    schemas: {
      Consent: consent,
      Message: {
        type: 'object',
        required: ['id', 'role', 'text'],
        properties: {
          id: {
            type: 'string',
            description: '메시지 고유 번호(영문·숫자·_.:- 80자까지)',
            example: 'm-0001',
          },
          role: {
            type: 'string',
            enum: ['CUSTOMER', 'BOT', 'AGENT'],
            description: '고객 / 챗봇 / 상담원',
          },
          text: {
            type: 'string',
            maxLength: 4000,
            example: '다음 달 15일에 강남에서 분당으로 이사해요',
          },
          at: { type: 'string', format: 'date-time', description: '보낸 시각(없으면 받은 시각)' },
        },
      },
      SessionIn: {
        type: 'object',
        properties: {
          phone: {
            type: 'string',
            description: '연락처(하이픈 있어도 됨). 보내면 consent 필요',
            example: '010-1234-5678',
          },
          customerName: { type: 'string', example: '홍길동' },
          consent: { $ref: '#/components/schemas/Consent' },
          fields: {
            type: 'object',
            additionalProperties: true,
            description:
              '챗봇이 대화에서 뽑은 값(보낼 때마다 합쳐짐). 권장 키: moveType(HOME|OFFICE), moveDate(YYYY-MM-DD), fromAddr, toAddr, rooms, note',
            example: {
              moveType: 'HOME',
              moveDate: '2027-01-15',
              fromAddr: '서울특별시 강남구 테헤란로 1',
            },
          },
          messages: {
            type: 'array',
            maxItems: 200,
            items: { $ref: '#/components/schemas/Message' },
          },
          ended: { type: 'boolean', description: '대화가 끝났으면 true' },
        },
      },
      SessionOut: {
        type: 'object',
        properties: {
          sessionId: { type: 'string', example: 'chat-20261210-abc123' },
          messageCount: { type: 'integer', example: 12 },
          hasContact: { type: 'boolean', description: '연락처를 받았는지' },
          knownCustomer: { type: 'boolean', description: '기존 고객 번호인지' },
        },
      },
      IntakeIn: {
        type: 'object',
        required: ['customerName', 'phone', 'consent'],
        properties: {
          sessionId: {
            type: 'string',
            description: '이 접수가 나온 대화(있으면 대화와 접수를 잇습니다)',
          },
          customerName: { type: 'string', example: '홍길동' },
          phone: { type: 'string', example: '010-1234-5678' },
          consent: { $ref: '#/components/schemas/Consent' },
          moveType: {
            type: 'string',
            enum: ['HOME', 'OFFICE'],
            description: '가정 이사 / 기업 이사',
          },
          moveDate: { type: 'string', format: 'date', example: '2027-01-15' },
          fromAddr: {
            type: 'string',
            description: '출발지 도로명 주소(시도부터)',
            example: '서울특별시 강남구 테헤란로 1',
          },
          fromAddrDetail: { type: 'string', example: '101동 1001호' },
          toAddr: { type: 'string', example: '경기도 성남시 분당구 판교역로 2' },
          toAddrDetail: { type: 'string' },
          memo: { type: 'string', maxLength: 1000, description: '고객 요청 사항' },
        },
      },
      IntakeOut: {
        type: 'object',
        properties: {
          result: {
            type: 'string',
            enum: ['LEAD', 'CALLBACK'],
            description: 'LEAD: 접수 완료 / CALLBACK: 날짜·출발지가 빠져 상담원이 다시 전화',
          },
          leadNo: { type: 'string', nullable: true, example: 'RC2612100001' },
          duplicated: {
            type: 'boolean',
            description: '같은 대화로 이미 접수한 경우 true(처음 결과를 돌려줌)',
          },
        },
      },
      Error: error,
    },
  },
  security: [{ ApiKey: [] }],
  paths: {
    '/public/chatbot/ping': {
      get: {
        summary: '열쇠·연결 확인',
        responses: {
          200: {
            description: '정상',
            content: {
              'application/json': { example: { ok: true, time: '2026-12-10T00:30:00.000Z' } },
            },
          },
          401: {
            description: '열쇠가 틀림',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
    '/public/chatbot/sessions/{sessionId}': {
      put: {
        summary: '대화 저장(이어 붙이기)',
        description:
          '대화가 오갈 때마다 보내 주세요. 처음이면 만들고, 있으면 새 메시지만 붙입니다. 연락처·뽑은 값도 같이 보낼 수 있습니다.',
        parameters: [
          { $ref: '#/components/parameters/DryRun' },
          {
            name: 'sessionId',
            in: 'path',
            required: true,
            schema: { type: 'string', pattern: '^[A-Za-z0-9_.:-]{1,80}$' },
            example: 'chat-20261210-abc123',
          },
        ],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/SessionIn' } } },
        },
        responses: {
          200: {
            description: '저장됨',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SessionOut' } },
            },
          },
          400: {
            description: '값이 잘못됨(동의 없이 연락처 등)',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          401: { description: '열쇠가 틀림' },
        },
      },
    },
    '/public/chatbot/intakes': {
      post: {
        parameters: [{ $ref: '#/components/parameters/DryRun' }],
        summary: '접수 만들기',
        description:
          '이사 날짜(moveDate)와 출발지(fromAddr)가 있으면 접수(경로: 챗봇)를 만듭니다. 빠졌으면 상담원 콜백 목록에 "챗봇" 표시로 남겨 상담원이 다시 전화합니다. 같은 sessionId로 두 번 보내면 처음 결과를 돌려줍니다.',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/IntakeIn' } } },
        },
        responses: {
          200: {
            description: '처리됨',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/IntakeOut' } } },
          },
          400: {
            description: '값이 잘못됨',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          401: { description: '열쇠가 틀림' },
        },
      },
    },
  },
};

/** 명세 보기 화면(Swagger UI) */
export const CHATBOT_DOCS_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>통인 CS Works — 챗봇 연동 명세</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
</head><body><div id="ui"></div>
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js" crossorigin></script>
<script>window.ui = SwaggerUIBundle({ url: './openapi.json', dom_id: '#ui' });</script>
</body></html>`;
