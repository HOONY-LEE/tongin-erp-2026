import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Inbox, RotateCcw, Search, Users } from 'lucide-react';
import { PageSkeleton } from '@web/components/ui';
import { formatPhone } from '@web/lib/phone';
import type { FieldWorkOrder } from '@web/field/fieldTypes';
import { todayKey } from '../plannerTypes';
import { useCrew } from './CrewData';
import { WORK_COLOR, WORK_TABS, inTab, workStatusLabel, type WorkTab } from './crewTypes';
import s from '../planner.module.css';

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={s.badge} style={{ background: WORK_COLOR[status] ?? '#7c8ba1' }}>
      {workStatusLabel(status)}
    </span>
  );
}

/** 내 작업 — 견적관리 목록과 같은 틀(상태 탭·검색, 태블릿 표 / 폰 카드) */
export default function CrewWorks() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { works, loading, error, reload } = useCrew();
  const [params, setParams] = useSearchParams();
  const tab = (WORK_TABS.find((k) => k === params.get('tab')) ?? 'today') as WorkTab;
  const [q, setQ] = useState('');
  const today = todayKey();

  const filtered = useMemo(() => {
    const text = q.trim().toLowerCase();
    const digits = text.replace(/\D/g, '');
    return (works ?? []).filter(
      (w) =>
        !text ||
        w.customerName.toLowerCase().includes(text) ||
        w.workNo.toLowerCase().includes(text) ||
        `${w.fromAddr ?? ''} ${w.toAddr ?? ''}`.toLowerCase().includes(text) ||
        (digits.length >= 3 && (w.customerPhone ?? '').replace(/\D/g, '').includes(digits)),
    );
  }, [works, q]);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        WORK_TABS.map((k) => [k, filtered.filter((w) => inTab(w, k, today)).length]),
      ) as Record<WorkTab, number>,
    [filtered, today],
  );
  const rows = useMemo(() => {
    const list = filtered.filter((w) => inTab(w, tab, today));
    // 끝난 작업은 최근 것부터, 나머지는 작업일 빠른 순
    return tab === 'done'
      ? list.sort((a, b) => (b.scheduledDate ?? '').localeCompare(a.scheduledDate ?? ''))
      : list.sort((a, b) => (a.scheduledDate ?? '9999').localeCompare(b.scheduledDate ?? '9999'));
  }, [filtered, tab, today]);

  const open = (w: FieldWorkOrder) => navigate(`/works/${w.id}`);
  const route = (w: FieldWorkOrder) => `${w.fromAddr ?? '-'} → ${w.toAddr ?? '-'}`;

  return (
    <>
      <h1 className={s.pageTitle}>{t('plan.crew.nav.works')}</h1>

      <div className={s.filters}>
        <label className={s.searchBox}>
          <Search size={20} />
          <input
            type="search"
            inputMode="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('plan.crew.search')}
            aria-label={t('plan.crew.search')}
          />
        </label>
        <button
          type="button"
          className={s.iconBtn}
          style={{ border: '1px solid var(--ark-color-gray-300)' }}
          onClick={() => {
            setQ('');
            void reload();
          }}
          aria-label={t('plan.refresh')}
        >
          <RotateCcw size={19} />
        </button>
      </div>

      <div className={s.toolbar}>
        <div className={`${s.segs} ${s.segsWide}`} role="tablist" aria-label={t('plan.col.status')}>
          {WORK_TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              className={s.seg}
              aria-selected={tab === k}
              onClick={() => setParams({ tab: k }, { replace: true })}
            >
              {t(`plan.crew.tab.${k}`)}
              <span className={s.segCount}>{counts[k]}</span>
            </button>
          ))}
        </div>
      </div>

      {loading && !works ? (
        <PageSkeleton />
      ) : error && !works ? (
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
            {q.trim()
              ? t('plan.emptySearch')
              : t('plan.emptyTab', { v0: t(`plan.crew.tab.${tab}`) })}
          </div>
          <div className={s.muted}>
            {q.trim() ? t('plan.emptySearchHint') : t('plan.emptyTabHint')}
          </div>
        </div>
      ) : (
        <>
          <div className={`${s.table} ${s.workTable}`}>
            <div className={s.thead}>
              <span>{t('plan.col.name')}</span>
              <span>{t('plan.crew.col.date')}</span>
              <span>{t('plan.crew.col.route')}</span>
              <span>{t('plan.crew.col.crew')}</span>
              <span className={s.rowStatus}>{t('plan.col.status')}</span>
            </div>
            {rows.map((w) => (
              <button key={w.id} type="button" className={s.row} onClick={() => open(w)}>
                <span className={s.rowName}>{w.customerName || '-'}</span>
                <span className={s.rowCell}>{w.scheduledDate ?? '-'}</span>
                <span className={s.rowCell}>{route(w)}</span>
                <span className={s.rowCell}>{w.crewCount || '-'}</span>
                <span className={s.rowStatus}>
                  <StatusBadge status={w.status} />
                </span>
              </button>
            ))}
          </div>

          <div className={s.cards}>
            {rows.map((w) => (
              <button key={w.id} type="button" className={s.leadCard} onClick={() => open(w)}>
                <div className={s.leadCardTop}>
                  <span className={s.leadCardName}>{w.customerName || '-'}</span>
                  <StatusBadge status={w.status} />
                </div>
                <div className={s.muted}>
                  {w.scheduledDate ?? '-'}
                  {w.customerPhone ? ` · ${formatPhone(w.customerPhone)}` : ''}
                </div>
                <div className={s.workRoute}>{route(w)}</div>
                {w.crewCount > 0 && (
                  <div
                    className={s.muted}
                    style={{ display: 'flex', gap: 4, alignItems: 'center' }}
                  >
                    <Users size={15} /> {t('plan.crew.crewN', { v0: w.crewCount })}
                  </div>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
