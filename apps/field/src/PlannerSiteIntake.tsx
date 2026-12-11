import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { api, ApiError } from '@web/lib/api';
import { useToast } from '@web/components/ui';
import { AddressField } from '@web/components/ui/AddressField';
import { SERVICE_LINES } from '@web/lib/leadCodes';
import { usePlanner } from './PlannerData';
import { todayKey, type PlannerLeadDetail } from './plannerTypes';
import s from './planner.module.css';

/** 현장접수에서 고를 상품 구분 — 일반(GENERAL)은 상담용이라 뺀다 */
const LINES = SERVICE_LINES.filter((l) => l.value !== 'GENERAL');

/** 010-1234-5678 모양으로(입력하는 동안) */
function formatTyping(raw: string): string {
  const v = raw.replace(/\D/g, '').slice(0, 11);
  if (v.startsWith('02')) {
    if (v.length <= 2) return v;
    if (v.length <= 5) return `${v.slice(0, 2)}-${v.slice(2)}`;
    if (v.length <= 9) return `${v.slice(0, 2)}-${v.slice(2, 5)}-${v.slice(5)}`;
    return `${v.slice(0, 2)}-${v.slice(2, 6)}-${v.slice(6)}`;
  }
  if (v.length <= 3) return v;
  if (v.length <= 7) return `${v.slice(0, 3)}-${v.slice(3)}`;
  if (v.length <= 10) return `${v.slice(0, 3)}-${v.slice(3, 6)}-${v.slice(6)}`;
  return `${v.slice(0, 3)}-${v.slice(3, 7)}-${v.slice(7)}`;
}

const NUM_KEYS = ['fromLat', 'fromLng', 'toLat', 'toLng'];

/**
 * 현장접수 — 옛 플래너 앱의 '현장접수'와 같은 칸(고객·이사 종류·전/후 주소·접수/상담/이사일).
 * CS works 접수와 같은 접수로 들어가고(접수 경로 '현장접수'), 담당 플래너는 나 — 바로 내 견적관리에 보인다.
 */
export default function PlannerSiteIntake() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const { reload } = usePlanner();
  const [v, setV] = useState<Record<string, string>>({ serviceLine: 'MOVING' });
  const [busy, setBusy] = useState(false);
  const set = (k: string, val: string) => setV((cur) => ({ ...cur, [k]: val }));

  const phoneDigits = (v.customerPhone ?? '').replace(/\D/g, '');
  const valid = !!v.customerName?.trim() && phoneDigits.length >= 9 && !!v.fromAddr;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      const body: Record<string, string | number> = {};
      for (const [k, val] of Object.entries(v)) {
        if (!val?.trim()) continue;
        body[k] = NUM_KEYS.includes(k) ? Number(val) : val.trim();
      }
      body.customerPhone = phoneDigits;
      const created = await api<PlannerLeadDetail>('/planner/leads', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      toast({ type: 'success', title: t('plan.site.done') });
      void reload();
      navigate(`/leads/${created.id}`, { replace: true });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('plan.site.failed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={s.detailHead}>
        <button
          type="button"
          className={`${s.iconBtn} ${s.tabletUp}`}
          onClick={() => navigate('/leads')}
          aria-label={t('plan.back')}
        >
          <ChevronLeft size={26} />
        </button>
        <h1 className={s.detailName}>{t('plan.site.title')}</h1>
      </div>

      <section className={`${s.card} ${s.intake}`}>
        {/* 담당자(나) — 읽기만 */}
        <div className={s.intakeMe}>
          <div className={s.kvItem}>
            <span className={s.kvLabel}>{t('plan.site.planner')}</span>
            <span className={s.kvValue}>{user?.employeeName ?? user?.loginId}</span>
          </div>
          <div className={s.kvItem}>
            <span className={s.kvLabel}>{t('plan.site.source')}</span>
            <span className={s.kvValue}>{t('leads.src.SITE')}</span>
          </div>
        </div>

        <div className={s.intakeGrid2}>
          <label className={s.field}>
            <span className={s.fieldLabel}>
              {t('plan.site.name')} <span className={s.req}>*</span>
            </span>
            <input
              className={s.intakeInput}
              value={v.customerName ?? ''}
              onChange={(e) => set('customerName', e.target.value)}
              placeholder={t('plan.site.name')}
              autoComplete="off"
            />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>
              {t('plan.site.phone')} <span className={s.req}>*</span>
            </span>
            <input
              className={s.intakeInput}
              value={v.customerPhone ?? ''}
              onChange={(e) => set('customerPhone', formatTyping(e.target.value))}
              placeholder="010-0000-0000"
              inputMode="tel"
              autoComplete="off"
            />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.site.line')}</span>
            <select
              className={s.intakeInput}
              value={v.serviceLine}
              onChange={(e) => set('serviceLine', e.target.value)}
            >
              {LINES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className={s.intakeAddr}>
          <AddressField
            addrPrefix="from"
            label={t('plan.site.from')}
            values={v}
            setField={set}
            required
          />
          <AddressField addrPrefix="to" label={t('plan.site.to')} values={v} setField={set} />
        </div>

        <div className={s.intakeGrid3}>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.site.received')}</span>
            <input className={s.intakeInput} type="date" value={todayKey()} readOnly disabled />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.site.visit')}</span>
            <input
              className={s.intakeInput}
              type="date"
              value={v.visitDate ?? ''}
              onChange={(e) => set('visitDate', e.target.value)}
            />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.site.move')}</span>
            <input
              className={s.intakeInput}
              type="date"
              value={v.moveDate ?? ''}
              onChange={(e) => set('moveDate', e.target.value)}
            />
          </label>
        </div>

        <label className={s.field}>
          <span className={s.fieldLabel}>{t('plan.site.request')}</span>
          <textarea
            className={s.intakeInput}
            rows={3}
            value={v.customerRequest ?? ''}
            onChange={(e) => set('customerRequest', e.target.value)}
            placeholder={t('plan.site.requestPh')}
          />
        </label>

        <button
          type="button"
          className={s.intakeSubmit}
          disabled={!valid || busy}
          onClick={() => void submit()}
        >
          {busy ? t('plan.site.sending') : t('plan.site.submit')}
        </button>
        {!valid && <div className={s.muted}>{t('plan.site.needs')}</div>}
      </section>
    </>
  );
}
