import type { TFunction } from 'i18next';
import { fmtDateTime } from '../../lib/dateFormat';

/** 승인받는 내보내기 조건(서버 SmsExportParams와 같은 모양) */
export interface ExportParams {
  scope?: 'mine' | 'all';
  /** 표 내보내기 — 화면 표의 내용을 맡아 둔 것(문자 내역은 조건으로 서버가 만든다) */
  table?: boolean;
  what?: string;
  columns?: string[];
  /** 표에 날짜가 없으면 비어 있다 */
  from?: string;
  to?: string;
  f?: string;
  q?: string;
  unmask: boolean;
  needs?: ('UNMASK' | 'YEAR')[];
}

/** 대표 승인 요청 한 건 — 웹 '대표 승인'과 현장앱이 같이 쓴다 */
export interface AccessRequest {
  id: string;
  kind: 'VIEW' | 'EXPORT';
  params: ExportParams | null;
  rowCount: number | null;
  downloadedAt: string | null;
  createdAt: string;
  requesterName: string;
  requesterOrg: string | null;
  requesterPosition: string | null;
  menu: string | null;
  reason: string;
  minutes: number;
  status: string;
  expired: boolean;
  expiresAt: string | null;
  decidedAt: string | null;
  deciderName: string | null;
  decisionNote: string | null;
}

/** 내보내기 조건을 사람이 읽는 [이름, 값]으로 */
export function exportSummary(
  t: TFunction,
  p: ExportParams,
  rowCount?: number | null,
): [string, string][] {
  const period: [string, string][] = p.from
    ? [[t('dacc.exp.period'), `${p.from} ~ ${p.to}`.replace(/-/g, '.')]]
    : [];
  const tail: [string, string][] = [
    [t('dacc.exp.privacy'), t(p.unmask ? 'dacc.exp.open' : 'dacc.exp.hidden')],
    ...(rowCount != null
      ? [
          [t('dacc.exp.count'), t('dacc.exp.rows', { v0: rowCount.toLocaleString() })] as [
            string,
            string,
          ],
        ]
      : []),
  ];
  if (p.table)
    return [
      [t('dacc.col.menu'), p.what ?? '-'],
      ...period,
      [t('dacc.exp.columns'), (p.columns ?? []).join(', ')],
      ...tail,
    ];
  let f: { ok?: string; type?: string; employeeName?: string[] } = {};
  try {
    f = JSON.parse(p.f ?? '{}') as typeof f;
  } catch {
    // 조건을 읽지 못해도 기간·가림은 보여 준다
  }
  const more = [
    f.ok && t(f.ok === 'yes' ? 'camp.sent' : 'camp.st.FAILED'),
    f.type && t(f.type === 'long' ? 'camp.long' : 'camp.short'),
    f.employeeName?.length && `${t('camp.col.sender')} ${f.employeeName.join(', ')}`,
    p.q && `${t('dacc.exp.search')} '${p.q}'`,
  ].filter(Boolean);
  return [
    ...period,
    [t('dacc.exp.scope'), t(p.scope === 'all' ? 'camp.allSms' : 'camp.mySms')],
    ...(more.length ? [[t('dacc.exp.filter'), more.join(' · ')] as [string, string]] : []),
    ...tail,
  ];
}

export const downloadedText = (t: TFunction, at: string | null) =>
  at ? t('dacc.exp.downloadedAt', { v0: fmtDateTime(at) }) : t('dacc.exp.notYet');
