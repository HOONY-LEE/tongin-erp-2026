import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { api, ApiError } from '@web/lib/api';
import { AddressField, DatePicker, Input, PhoneInput, Select, Textarea, useToast } from './ui';
import { dropDraft, readDraft, sweepDrafts, writeDraft } from '@web/components/estimate/draft';
import { SERVICE_LINES } from '@web/lib/leadCodes';
import { usePlanner } from './PlannerData';
import { todayKey, type PlannerLead, type PlannerLeadDetail } from './plannerTypes';
import s from './planner.module.css';

/** 현장접수에서 고를 상품 구분 — 일반(GENERAL)은 상담용이라 뺀다 */
const LINES = SERVICE_LINES.filter((l) => l.value !== 'GENERAL');

const NUM_KEYS = ['fromLat', 'fromLng', 'toLat', 'toLng'];

/** 등록을 보냈는데 응답을 못 받은 적이 있다 — 다시 보내기 전에 이미 들어갔는지 본다(화면용, 서버로 보내지 않음) */
const SENT = '_sent';
/** 서버에 들어갔는지 알 수 없는 실패 */
const LOST = ['OFFLINE', 'NETWORK', 'BAD_RESPONSE'];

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
  // 기업이전 메뉴의 + 단추는 ?line=B2B_MOVING 으로 온다
  const [params] = useSearchParams();
  const presetLine = LINES.some((l) => l.value === params.get('line'))
    ? params.get('line')!
    : 'MOVING';
  // 등록하지 못한 입력은 이 기기에 보관했다가, 다시 열면 되살린다
  const draftKey = `${user?.userId}.intake.${presetLine}`;
  const [kept, setKept] = useState(() => readDraft<Record<string, string>>(draftKey)?.form ?? null);
  const [v, setV] = useState<Record<string, string>>(kept ?? { serviceLine: presetLine });
  const [busy, setBusy] = useState(false);
  useEffect(sweepDrafts, []);
  useEffect(() => {
    const typed = Object.entries(v).some(([k, val]) => k !== 'serviceLine' && !!val?.trim());
    if (typed) writeDraft(draftKey, null, v);
    else dropDraft(draftKey);
  }, [draftKey, v]);
  const startOver = () => {
    setV({ serviceLine: presetLine });
    setKept(null);
  };
  const set = (k: string, val: string) => setV((cur) => ({ ...cur, [k]: val }));

  const phoneDigits = (v.customerPhone ?? '').replace(/\D/g, '');
  const valid = !!v.customerName?.trim() && phoneDigits.length >= 9 && !!v.fromAddr;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const open = (lead: PlannerLead) => {
      dropDraft(draftKey);
      toast({ type: 'success', title: t('plan.site.done') });
      void reload();
      navigate(`/leads/${lead.id}`, {
        replace: true,
        state: v.serviceLine === 'B2B_MOVING' ? { from: '/corp' } : undefined,
      });
    };
    try {
      if (v[SENT]) {
        const mine = await api<PlannerLead[]>('/planner/leads?scope=mine');
        const already = mine.find(
          (l) =>
            l.site &&
            l.receivedDate.slice(0, 10) === v[SENT] &&
            l.serviceLine === v.serviceLine &&
            l.customerName === v.customerName.trim() &&
            (l.customerPhone ?? '').replace(/\D/g, '') === phoneDigits,
        );
        if (already) return open(already);
      }
      const body: Record<string, string | number> = {};
      for (const [k, val] of Object.entries(v)) {
        if (k === SENT || !val?.trim()) continue;
        body[k] = NUM_KEYS.includes(k) ? Number(val) : val.trim();
      }
      body.customerPhone = phoneDigits;
      const created = await api<PlannerLeadDetail>('/planner/leads', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      open(created);
    } catch (e) {
      if (e instanceof ApiError && LOST.includes(e.code)) {
        setV((cur) => ({ ...cur, [SENT]: cur[SENT] || todayKey() }));
        toast({ type: 'warning', title: t('plan.site.kept') });
      } else {
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('plan.site.failed') });
      }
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
      </div>

      <section className={`${s.card} ${s.intake}`}>
        {kept && (
          <div className={s.intakeKept} role="status">
            <span>{t('plan.site.restored')}</span>
            <button type="button" className={s.btn} onClick={startOver}>
              {t('plan.site.startOver')}
            </button>
          </div>
        )}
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
            <Input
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
            <PhoneInput
              value={v.customerPhone ?? ''}
              onChange={(digits) => set('customerPhone', digits)}
            />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.site.line')}</span>
            <Select
              value={v.serviceLine}
              onValueChange={(val) => set('serviceLine', val)}
              options={LINES.map((l) => ({ value: l.value, label: l.label }))}
              aria-label={t('plan.site.line')}
            />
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
            <DatePicker value={todayKey()} onChange={() => undefined} disabled />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.site.visit')}</span>
            <DatePicker value={v.visitDate} onChange={(val) => set('visitDate', val)} clearable />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('plan.site.move')}</span>
            <DatePicker value={v.moveDate} onChange={(val) => set('moveDate', val)} clearable />
          </label>
        </div>

        <label className={s.field}>
          <span className={s.fieldLabel}>{t('plan.site.request')}</span>
          <Textarea
            minRows={3}
            resize="vertical"
            value={v.customerRequest ?? ''}
            onChange={(e) => set('customerRequest', e.target.value)}
            placeholder={t('plan.site.requestPh')}
          />
        </label>
      </section>

      {/* 등록 — 스크롤과 상관없이 늘 아래에. 꼭 필요한 칸을 다 넣어야 눌린다 */}
      <div className={s.intakeBar}>
        {!valid && <span className={s.muted}>{t('plan.site.needs')}</span>}
        <button
          type="button"
          className={s.intakeSubmit}
          disabled={!valid || busy}
          onClick={() => void submit()}
        >
          {busy ? t('plan.site.sending') : t('plan.site.submit')}
        </button>
      </div>
    </>
  );
}
