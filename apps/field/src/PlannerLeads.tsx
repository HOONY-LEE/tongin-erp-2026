import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, Inbox, Plus, RotateCcw } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { DatePicker, ListSkeleton, PHONE_Q, SearchInput, useMediaQuery } from './ui';
import { formatPhone } from '@web/lib/phone';
import { usePlanner } from './PlannerData';
import {
  STAGES,
  STATUS_COLOR,
  stageOf,
  statusKey,
  statusLabel,
  visitLabel,
  type PlannerLead,
  type StageKey,
} from './plannerTypes';
import s from './planner.module.css';

function StatusBadge({ lead }: { lead: PlannerLead }) {
  return (
    <span className={s.badge} style={{ background: STATUS_COLOR[statusKey(lead)] ?? '#7c8ba1' }}>
      {statusLabel(lead)}
    </span>
  );
}

/** 떠 있는 현장접수 단추 — 맨 위에서는 +만, 목록을 내리면 글자까지 펼친다 */
function AddFab({ label, onClick }: { label: string; onClick: () => void }) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const read = () => setWide(window.scrollY > 24);
    read();
    window.addEventListener('scroll', read, { passive: true });
    return () => window.removeEventListener('scroll', read);
  }, []);
  return (
    <button type="button" className={s.fab} data-wide={wide} onClick={onClick} aria-label={label}>
      <Plus size={24} aria-hidden />
      <span className={s.fabLabel}>
        <span>{label}</span>
      </span>
    </button>
  );
}

/** 탭별 정렬 — 미견적은 방문일 빠른 순(예약 없는 건 맨 위: 먼저 전화할 것), 작업은 이사일 순 */
function sortFor(stage: StageKey, rows: PlannerLead[]): PlannerLead[] {
  const list = [...rows];
  if (stage === 'todo')
    return list.sort(
      (a, b) =>
        (a.visitDate ?? '').localeCompare(b.visitDate ?? '') ||
        b.receivedDate.localeCompare(a.receivedDate),
    );
  if (stage === 'work' || stage === 'contracted')
    return list.sort((a, b) => (a.moveDate ?? '9999').localeCompare(b.moveDate ?? '9999'));
  return list;
}

/**
 * 견적관리 — 내게 배정된 접수. 옛 앱과 같은 상태 탭(미견적·미계약·계약·작업·전체).
 * line을 주면 그 상품 종류만(기업이전 메뉴 = B2B_MOVING) 보이고, + 단추도 그 종류로 접수한다.
 */
export default function PlannerLeads({ line }: { line?: string } = {}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const { leads, loading, error, reload } = usePlanner();
  const [params, setParams] = useSearchParams();
  const stage = (STAGES.find((k) => k === params.get('tab')) ?? 'todo') as StageKey;
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  // 폰은 날짜 칸을 달력 단추 하나로 접어 두고, 누르면 아래에 펼친다
  const phone = useMediaQuery(PHONE_Q);
  const [dateOpen, setDateOpen] = useState(false);

  const filtered = useMemo(() => {
    const text = q.trim().toLowerCase();
    const digits = text.replace(/\D/g, '');
    return (leads ?? []).filter((l) => {
      if (line && l.serviceLine !== line) return false;
      if (from && l.receivedDate < from) return false;
      if (to && l.receivedDate > to) return false;
      if (!text) return true;
      return (
        l.customerName.toLowerCase().includes(text) ||
        l.leadNo.toLowerCase().includes(text) ||
        (digits.length >= 3 && (l.customerPhone ?? '').replace(/\D/g, '').includes(digits))
      );
    });
  }, [leads, q, from, to, line]);

  const counts = useMemo(() => {
    const c: Record<StageKey, number> = { todo: 0, pending: 0, contracted: 0, work: 0, all: 0 };
    for (const l of filtered) {
      c.all++;
      const st = stageOf(l.status);
      if (st !== 'canceled') c[st]++;
    }
    return c;
  }, [filtered]);

  const rows = useMemo(
    () =>
      sortFor(
        stage,
        stage === 'all' ? filtered : filtered.filter((l) => stageOf(l.status) === stage),
      ),
    [filtered, stage],
  );

  const filtering = !!(q.trim() || from || to);
  // 기업이전 메뉴에서 연 상세는 뒤로 가기가 기업이전 목록으로
  const back = line ? '/corp' : undefined;
  const open = (l: PlannerLead) =>
    navigate(`/leads/${l.id}`, back ? { state: { from: back } } : undefined);
  const addPath = line ? `/leads/new?line=${line}` : '/leads/new';
  const addLabel = line ? t('plan.site.addCorp') : t('plan.site.add');
  const dash = (v: string | null) => v || '-';

  return (
    <>
      <div className={s.filters}>
        <SearchInput
          className={s.searchInput}
          value={q}
          onChange={setQ}
          placeholder={t('plan.search')}
          ariaLabel={t('plan.search')}
        />
        {phone && (
          <button
            type="button"
            className={s.squareBtn}
            data-on={dateOpen || !!(from || to)}
            onClick={() => setDateOpen((v) => !v)}
            aria-label={t('plan.dateFilter')}
            aria-expanded={dateOpen}
          >
            <CalendarDays size={22} />
          </button>
        )}
        {(!phone || dateOpen) && (
          <div className={s.dateRange}>
            <DatePicker
              className={s.dateInput}
              value={from}
              max={to || undefined}
              onChange={setFrom}
              placeholder={t('plan.dateFrom')}
              clearable
            />
            <span className={s.muted}>~</span>
            <DatePicker
              className={s.dateInput}
              value={to}
              min={from || undefined}
              onChange={setTo}
              placeholder={t('plan.dateTo')}
              clearable
            />
            <button
              type="button"
              className={s.iconBtn}
              style={{ border: '1px solid var(--ark-color-gray-300)' }}
              onClick={() => {
                setQ('');
                setFrom('');
                setTo('');
                void reload();
              }}
              aria-label={filtering ? t('plan.resetFilter') : t('plan.refresh')}
            >
              <RotateCcw size={19} />
            </button>
          </div>
        )}
      </div>

      <div className={s.toolbar}>
        <div className={`${s.segs} ${s.segsWide}`} role="tablist" aria-label={t('plan.col.status')}>
          {STAGES.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              className={s.seg}
              aria-selected={stage === k}
              onClick={() => setParams({ tab: k }, { replace: true })}
            >
              {t(`plan.tab.${k}`)}
              {!phone && <span className={s.segCount}>{counts[k]}</span>}
            </button>
          ))}
        </div>
        {!phone && <span className={s.spacer} />}
        {/* 현장접수 — 현장에서 바로 받은 고객을 접수로 올린다(담당 플래너 = 나). 폰은 메뉴바 위에 떠 있는 단추 */}
        {can('LEAD.CREATE') &&
          (phone ? (
            <AddFab label={addLabel} onClick={() => navigate(addPath)} />
          ) : (
            <button
              type="button"
              className={`${s.btn} ${s.btnDark}`}
              onClick={() => navigate(addPath)}
            >
              <Plus size={20} />
              {addLabel}
            </button>
          ))}
      </div>

      {loading && !leads ? (
        <ListSkeleton />
      ) : error && !leads ? (
        <div className={`${s.card} ${s.empty}`}>
          <div className={s.emptyTitle}>{t('plan.loadFailed')}</div>
          <div className={s.muted}>{error}</div>
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary}`}
            onClick={() => void reload()}
          >
            {t('plan.retry')}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className={`${s.card} ${s.empty}`}>
          <span className={s.emptyIcon}>
            <Inbox size={26} />
          </span>
          <div className={s.emptyTitle}>
            {filtering ? t('plan.emptySearch') : t('plan.emptyTab', { v0: t(`plan.tab.${stage}`) })}
          </div>
          <div className={s.muted}>
            {filtering ? t('plan.emptySearchHint') : t('plan.emptyTabHint')}
          </div>
        </div>
      ) : (
        <>
          <div className={s.table}>
            <div className={s.thead}>
              <span>{t('plan.col.name')}</span>
              <span>{t('plan.col.phone')}</span>
              <span>{t('plan.col.received')}</span>
              <span>{t('plan.col.visit')}</span>
              <span>{t('plan.col.move')}</span>
              <span className={s.rowStatus}>{t('plan.col.status')}</span>
            </div>
            {rows.map((l) => (
              <button key={l.id} type="button" className={s.row} onClick={() => open(l)}>
                <span className={s.rowName}>{l.customerName || '-'}</span>
                <span className={s.rowCell}>
                  {dash(l.customerPhone && formatPhone(l.customerPhone))}
                </span>
                <span className={s.rowCell}>{l.receivedDate}</span>
                <span className={s.rowCell}>{dash(visitLabel(l))}</span>
                <span className={s.rowCell}>{dash(l.moveDate)}</span>
                <span className={s.rowStatus}>
                  <StatusBadge lead={l} />
                </span>
              </button>
            ))}
          </div>

          <div className={`${s.cards} ${s.withFab}`}>
            {rows.map((l) => (
              <button key={l.id} type="button" className={s.leadCard} onClick={() => open(l)}>
                <div className={s.leadCardTop}>
                  <span className={s.leadCardName}>{l.customerName || '-'}</span>
                  {l.site && (
                    <span className={`${s.badge} ${s.badgeSite}`}>{t('plan.siteBadge')}</span>
                  )}
                  <StatusBadge lead={l} />
                </div>
                <div className={s.leadCardPhone}>
                  {dash(l.customerPhone && formatPhone(l.customerPhone))}
                </div>
                <div className={s.leadCardDates}>
                  <span>
                    {t('plan.short.received')} {l.receivedDate}
                  </span>
                  <span>
                    {t('plan.short.visit')} {dash(l.visitDate)}
                  </span>
                  <span>
                    {t('plan.short.move')} {dash(l.moveDate)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
