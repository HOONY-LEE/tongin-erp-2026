import { once } from 'node:events';
import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import ExcelJS from 'exceljs';
import type { Response } from 'express';
import type { AuthPrincipal } from '@tongin/shared';
import { writeAccessLog } from '../../audit/access-log';
import { parseFilter } from '../../common/list-filter';
import { maskMessage, maskPersonName, maskPhoneCell } from '../../common/util/pii-text';
import { PrismaService } from '../../prisma/prisma.service';
import { DATA_RECENT_DAYS, DataAccessService } from '../data-access/data-access.service';
import { CsSmsService, type SmsQuery } from './cs-sms.service';

export const SMS_EXPORT_MENU = '/sms-history';
const BATCH = 2000;
/** 엑셀은 서버가 압축까지 해야 해서 이만큼만 — 더 많으면 CSV */
const XLSX_MAX = 100_000;
/** 한꺼번에 만드는 파일 수 — 서버가 작아 여럿이 겹치면 다른 화면이 느려진다 */
const RUNNING_MAX = 2;

/** 내보내기 조건 — 승인 요청에 그대로 저장된다 */
export interface SmsExportParams extends SmsQuery {
  from: string;
  to: string;
  /** 고객명·전화번호를 가리지 않고 */
  unmask: boolean;
}
export type ExportNeed = 'UNMASK' | 'YEAR';

const DAY = 86_400_000;
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
/** 문자 길이(EUC-KR) — 화면과 같은 기준, 90바이트 넘으면 장문 */
const isLong = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 1 : 2), 0) > 90;
const csvCell = (v: string) => {
  const s = /^[=+@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const kst = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul',
  dateStyle: 'short',
  timeStyle: 'short',
});
const phoneText = (s: string) => {
  const d = s.replace(/\D/g, '');
  return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : s;
};

const HEAD = ['보낸 일시', '고객', '받는 번호', '보낸 사람', '종류', '제목', '내용', '결과'];

/**
 * 문자 발송 내역 내보내기 — 파일은 서버가 만든다(화면에서 만들면 가리기·승인을 건너뛸 수 있다).
 *  · 고객명·전화번호는 기본으로 가린다(문자 내용 속 이름·번호도).
 *  · 가리지 않거나, 1년치 이상이거나, 1년 지난 문자가 들어 있으면 대표 승인. 승인된 조건 그대로 24시간 동안 내려받는다.
 *  · 최고 관리자와 대표는 승인 없이.
 */
@Injectable()
export class CsSmsExportService {
  private readonly logger = new Logger('SmsExport');
  private running = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: CsSmsService,
    private readonly access: DataAccessService,
  ) {}

  private needs(q: SmsExportParams): ExportNeed[] {
    const from = Date.parse(q.from);
    const to = Date.parse(q.to);
    if (!(from <= to)) throw new BadRequestException('기간을 다시 골라 주세요.');
    const days = (to - from) / DAY + 1;
    const old = (Date.parse(today()) - from) / DAY >= DATA_RECENT_DAYS;
    return [
      ...(q.unmask ? (['UNMASK'] as const) : []),
      ...(days >= DATA_RECENT_DAYS || old ? (['YEAR'] as const) : []),
    ];
  }

  async check(p: AuthPrincipal, q: SmsExportParams) {
    const need = this.needs(q);
    const exempt = this.access.exempt(p);
    const needs = exempt ? [] : need;
    const count = await this.prisma.csSms.count({ where: await this.sms.smsWhere(p, q) });
    return { count, needs, exempt, xlsxMax: XLSX_MAX };
  }

  async request(p: AuthPrincipal, q: SmsExportParams, reason: string) {
    const { count, needs } = await this.check(p, q);
    if (!needs.length) throw new BadRequestException('승인 없이 내려받을 수 있습니다.');
    if (!count) throw new BadRequestException('내보낼 문자가 없습니다.');
    const { scope, from, to, f, q: text, unmask } = q;
    return this.access.requestExport(p, {
      reason,
      menu: SMS_EXPORT_MENU,
      what: '문자 발송 내역',
      params: { scope, from, to, f, q: text, unmask, needs },
      rowCount: count,
    });
  }

  mine(p: AuthPrincipal) {
    return this.access.myExports(p, SMS_EXPORT_MENU);
  }

  /** 승인 없이 되는 조건만 바로 */
  async direct(p: AuthPrincipal, q: SmsExportParams, format: 'csv' | 'xlsx', res: Response) {
    if (this.needs(q).length && !this.access.exempt(p))
      throw new ForbiddenException('대표 승인이 필요한 내보내기입니다.');
    await this.write(p, q, await this.sms.smsWhere(p, q), format, res);
  }

  /** 승인된 요청 — 저장해 둔 조건으로, 요청한 때까지 보낸 문자만 */
  async approved(p: AuthPrincipal, id: string, format: 'csv' | 'xlsx', res: Response) {
    const r = await this.access.approvedExport(p, id, SMS_EXPORT_MENU);
    const q = r.params as unknown as SmsExportParams;
    const where = { AND: [await this.sms.smsWhere(p, q), { at: { lte: r.createdAt } }] };
    if (await this.write(p, q, where, format, res, id)) await this.access.markDownloaded(id);
  }

  private async write(
    p: AuthPrincipal,
    q: SmsExportParams,
    where: Prisma.CsSmsWhereInput,
    format: 'csv' | 'xlsx',
    res: Response,
    requestId?: string,
  ): Promise<boolean> {
    if (this.running >= RUNNING_MAX)
      throw new BadRequestException('다른 내보내기가 진행 중입니다. 잠시 뒤 다시 해 주세요.');
    this.running++;
    try {
      if (format === 'xlsx' && (await this.prisma.csSms.count({ where })) > XLSX_MAX)
        throw new BadRequestException('10만 건이 넘으면 CSV로 내려받아 주세요.');
      const type = parseFilter(q.f).type;
      const mask = q.unmask !== true;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader(
        'Content-Type',
        format === 'csv'
          ? 'text/csv; charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      const book =
        format === 'xlsx' ? new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res }) : null;
      const sheet = book?.addWorksheet('문자 발송 내역');
      if (sheet) {
        sheet.columns = [17, 12, 16, 12, 8, 20, 80, 8].map((width) => ({ width }));
        sheet.addRow(HEAD).commit();
        // 맨 앞 BOM — 없으면 한국어 엑셀이 한글을 깨뜨린다
      } else res.write(`\uFEFF${HEAD.join(',')}\r\n`);

      let rowCount = 0;
      let last: { at: Date; id: string } | null = null;
      while (!res.destroyed) {
        const rows: {
          id: string;
          at: Date;
          phone: string;
          customerId: string | null;
          employeeId: string | null;
          title: string | null;
          body: string;
          ok: boolean;
        }[] = await this.prisma.csSms.findMany({
          where: last
            ? {
                AND: [
                  where,
                  { at: { lte: last.at } },
                  { OR: [{ at: { lt: last.at } }, { id: { lt: last.id } }] },
                ],
              }
            : where,
          orderBy: [{ at: 'desc' }, { id: 'desc' }],
          take: BATCH,
          select: {
            id: true,
            at: true,
            phone: true,
            customerId: true,
            employeeId: true,
            title: true,
            body: true,
            ok: true,
          },
        });
        if (!rows.length) break;
        const tail = rows[rows.length - 1];
        last = { at: tail.at, id: tail.id };
        const ids = (k: 'customerId' | 'employeeId') => [
          ...new Set(rows.map((r) => r[k]).filter((x): x is string => !!x)),
        ];
        const [customers, employees] = await Promise.all([
          this.prisma.customer.findMany({
            where: { id: { in: ids('customerId') } },
            select: { id: true, name: true },
          }),
          this.prisma.employee.findMany({
            where: { id: { in: ids('employeeId') } },
            select: { id: true, name: true },
          }),
        ]);
        const cust = new Map(customers.map((c) => [c.id, c.name]));
        const emp = new Map(employees.map((e) => [e.id, e.name]));
        const out: string[][] = [];
        for (const r of rows) {
          const long = isLong(r.body);
          if ((type === 'short' && long) || (type === 'long' && !long)) continue;
          const name = (r.customerId && cust.get(r.customerId)) || '';
          const text = (s: string | null) => (s ? (mask ? maskMessage(s, [name]) : s) : '');
          out.push([
            kst.format(r.at),
            mask ? maskPersonName(name) : name,
            mask ? maskPhoneCell(r.phone) : phoneText(r.phone),
            (r.employeeId && emp.get(r.employeeId)) || '',
            long ? '장문' : '단문',
            text(r.title),
            text(r.body),
            r.ok ? '보냄' : '실패',
          ]);
        }
        rowCount += out.length;
        if (sheet) for (const r of out) sheet.addRow(r).commit();
        else if (!res.write(out.map((r) => `${r.map(csvCell).join(',')}\r\n`).join('')))
          await Promise.race([once(res, 'drain'), once(res, 'close')]);
        // 큰 파일을 만드는 동안에도 다른 요청이 끼어들 수 있게
        await new Promise((r) => setImmediate(r));
        if (rows.length < BATCH) break;
      }
      const done = !res.destroyed;
      if (done) {
        if (book) await book.commit();
        else res.end();
      }
      await writeAccessLog(this.prisma, {
        resource: `table:${SMS_EXPORT_MENU}`,
        action: 'EXPORT',
        actorUserId: p.userId,
        method: 'GET',
        path: SMS_EXPORT_MENU,
        detail: {
          fileName: '문자발송내역',
          format,
          rowCount,
          columns: HEAD,
          masked: mask ? ['고객', '받는 번호', '내용 속 이름·번호'] : [],
          from: q.from,
          to: q.to,
          ...(requestId && { approvedRequestId: requestId }),
          ...(!done && { stopped: true }),
        },
      });
      return done;
    } catch (e) {
      // 파일을 보내던 중이면 반쪽 파일이 '다 받은 것'처럼 보이지 않게 연결을 끊는다
      if (!res.headersSent) throw e;
      this.logger.error(`내보내기 중단: ${(e as Error).message}`);
      res.destroy();
      return false;
    } finally {
      this.running--;
    }
  }
}
