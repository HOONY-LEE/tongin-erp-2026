import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  ChevronLeft,
  FileText,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  X,
} from 'lucide-react';
import i18n from '@web/i18n';
import { api, ApiError, openDocument } from '@web/lib/api';
import { useAuth } from '@web/auth/AuthContext';
import { formatPhone } from '@web/lib/phone';
import { PageSkeleton, useToast } from '@web/components/ui';
import { StepTabs, type StepDef } from '@web/components/estimate/parts';
import { BasicTab } from '@web/components/estimate/BasicTab';
import { ItemsTab } from '@web/components/estimate/ItemsTab';
import { OptionsTab } from '@web/components/estimate/OptionsTab';
import { SummaryTab } from '@web/components/estimate/SummaryTab';
import { SendEstimateModal } from '@web/components/estimate/SendEstimate';
import type { EstimateDetailData } from '@web/components/estimate/types';
import { usePlanner } from './PlannerData';
import {
  STATUS_COLOR,
  fullAddr,
  mapLink,
  statusKey,
  statusLabel,
  todayKey,
  visitLabel,
  type PlannerLeadDetail as Detail,
} from './plannerTypes';
import s from './planner.module.css';

/** 견적서 작성 순서 — CS works·옛 플래너 앱과 같은 4단계 */
const STEPS: StepDef[] = [
  { key: 'basic', label: i18n.t('est.tab.basic') },
  { key: 'items', label: i18n.t('est.tab.items') },
  { key: 'options', label: i18n.t('est.tab.options') },
  { key: 'summary', label: i18n.t('est.tab.summary') },
];
type StepKey = 'basic' | 'items' | 'options' | 'summary';

/** 방문 시각 — 30분 단위로 큰 단추(오전 8시~오후 8시) */
const TIME_SLOTS = Array.from({ length: 25 }, (_, i) => {
  const h = 8 + Math.floor(i / 2);
  return `${String(h).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
});

function VisitSheet({
  lead,
  onClose,
  onSaved,
}: {
  lead: Detail;
  onClose: () => void;
  onSaved: (next: Detail) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [date, setDate] = useState(lead.visitDate ?? '');
  const [time, setTime] = useState(lead.visitTime ?? '');
  const [saving, setSaving] = useState(false);

  const save = async (clear = false) => {
    if (!clear && !date) {
      toast({ type: 'warning', title: t('plan.visitNeedDate') });
      return;
    }
    setSaving(true);
    try {
      const next = await api<Detail>(`/planner/leads/${lead.id}/visit`, {
        method: 'PUT',
        body: JSON.stringify(
          clear
            ? { visitDate: null, visitTime: null }
            : { visitDate: date, visitTime: time || null },
        ),
      });
      toast({ type: 'success', title: clear ? t('plan.visitCleared') : t('plan.visitSaved') });
      onSaved(next);
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('common.saveFailed') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={s.overlay} onClick={onClose}>
      <div
        className={s.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={t('plan.visitTitle')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={s.sheetHead}>
          <h2 className={s.sheetTitle}>
            {t('plan.visitTitle')} · {lead.customerName}
          </h2>
          <button
            type="button"
            className={s.iconBtn}
            onClick={onClose}
            aria-label={t('plan.close')}
          >
            <X size={22} />
          </button>
        </div>
        <label className={s.field}>
          <span className={s.fieldLabel}>{t('plan.visitDate')}</span>
          <input
            type="date"
            className={s.bigInput}
            value={date}
            min={lead.visitDate && lead.visitDate < todayKey() ? undefined : todayKey()}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <div className={s.field}>
          <span className={s.fieldLabel}>{t('plan.visitTime')}</span>
          <div className={s.chips}>
            {TIME_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                className={s.chip}
                aria-pressed={time === slot}
                onClick={() => setTime(time === slot ? '' : slot)}
              >
                {slot}
              </button>
            ))}
          </div>
        </div>
        <div className={s.sheetFoot}>
          {lead.visitDate && (
            <button
              type="button"
              className={`${s.btn} ${s.btnDanger}`}
              disabled={saving}
              onClick={() => void save(true)}
            >
              {t('plan.visitClear')}
            </button>
          )}
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary}`}
            disabled={saving}
            onClick={() => void save()}
          >
            {t('plan.save')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 접수 상세 — 왼쪽(폰은 위): 고객 연락·방문 예약·요청사항, 오른쪽(폰은 아래): 견적 4단계.
 * 견적 탭은 CS works 견적 화면과 같은 부품·같은 API라 여기서 저장하면 CS works에 그대로 보인다.
 */
export default function PlannerLeadDetail() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { can } = useAuth();
  const { patch } = usePlanner();
  const [lead, setLead] = useState<Detail | null>(null);
  const [est, setEst] = useState<EstimateDetailData | null>(null);
  const [estError, setEstError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [visitOpen, setVisitOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [params, setParams] = useSearchParams();
  const tab = (STEPS.find((x) => x.key === params.get('tab'))?.key ?? 'basic') as StepKey;
  const setTab = (key: string) => setParams({ tab: key }, { replace: true });

  const loadLead = useCallback(async () => {
    const next = await api<Detail>(`/planner/leads/${id}`);
    setLead(next);
    patch(next);
    return next;
  }, [id, patch]);

  const loadEstimate = useCallback(async () => {
    try {
      // 접수의 견적(없으면 만들어서) — CS works '접수 상세 = 견적서'와 같은 견적
      const { estimateId } = await api<{ estimateId: string }>(`/estimates/for-lead/${id}`, {
        method: 'POST',
      });
      setEst(await api<EstimateDetailData>(`/estimates/${estimateId}`));
      setEstError(null);
    } catch (e) {
      setEstError(e instanceof ApiError ? e.message : t('plan.estimateOpenFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLead(null);
    setEst(null);
    void Promise.all([
      loadLead().catch((e) => {
        if (alive)
          toast({ type: 'error', title: e instanceof ApiError ? e.message : t('plan.loadFailed') });
      }),
      loadEstimate(),
    ]).finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [loadLead, loadEstimate, toast, t]);

  const [dirtyHandlers] = useState(
    () =>
      Object.fromEntries(
        STEPS.map((x) => [
          x.key,
          (v: boolean) => setDirty((d) => (d[x.key] === v ? d : { ...d, [x.key]: v })),
        ]),
      ) as Record<StepKey, (v: boolean) => void>,
  );
  const anyDirty = Object.values(dirty).some(Boolean);
  useEffect(() => {
    if (!anyDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [anyDirty]);

  if (!lead) return loading ? <PageSkeleton /> : null;

  const phone = lead.customerPhone;
  const digits = phone?.replace(/\D/g, '') ?? '';
  const from = fullAddr(lead.fromAddr, lead.fromAddrDetail);
  const to = fullAddr(lead.toAddr, lead.toAddrDetail);
  const closed = lead.status === 'DONE' || lead.status === 'CANCELED';
  const canEdit = can('ESTIMATE.UPDATE') && !closed;
  const canVisit = can('LEAD.UPDATE') && !closed;

  // 기본정보 탭에서 방문일·이사일·주소를 고치면 왼쪽 요약도 같이 맞춘다
  const onSaved = (next: EstimateDetailData) => {
    setEst(next);
    void loadLead().catch(() => undefined);
  };
  const tabProps = { data: est as EstimateDetailData, canEdit, onSaved };
  // 고객이 서명한 견적은 금액·상품을 바꾸지 않는다 — 서버도 막는다
  const signedLock = est?.meta.signedAt ? t('est.signedLocked') : undefined;
  const priceProps = { ...tabProps, canEdit: canEdit && !signedLock, lockedReason: signedLock };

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
        <h1 className={s.detailName}>{lead.customerName || '-'}</h1>
        <span
          className={s.badge}
          style={{ background: STATUS_COLOR[statusKey(lead)] ?? '#7c8ba1' }}
        >
          {statusLabel(lead)}
        </span>
        <span className={s.spacer} />
        <span className={s.detailNo}>{lead.leadNo}</span>
      </div>

      <div className={s.detailGrid}>
        <div className={s.detailSide}>
          <div className={s.actions}>
            <a
              className={`${s.btn} ${s.btnPrimary}`}
              href={digits ? `tel:${digits}` : undefined}
              aria-disabled={!digits}
            >
              <Phone size={22} />
              {t('plan.call')}
            </a>
            <a
              className={s.btn}
              href={digits ? `sms:${digits}` : undefined}
              aria-disabled={!digits}
            >
              <MessageSquare size={22} />
              {t('plan.sms')}
            </a>
            <a
              className={s.btn}
              href={lead.fromAddr ? mapLink(lead.fromAddr) : undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!lead.fromAddr}
            >
              <MapPin size={22} />
              {t('plan.map')}
            </a>
          </div>

          <section className={`${s.card} ${s.visitBox}`}>
            <div className={s.sectionHead} style={{ marginBottom: 0 }}>
              <CalendarClock size={20} />
              <h2 className={s.sectionTitle}>{t('plan.visitTitle')}</h2>
            </div>
            {lead.visitDate ? (
              <div className={s.visitWhen}>
                {visitLabel(lead)}
                {!lead.visitTime && (
                  <span className={s.muted} style={{ fontSize: '0.7em', marginLeft: 8 }}>
                    {t('plan.visitTimeNone')}
                  </span>
                )}
              </div>
            ) : (
              <div>{t('plan.visitNone')}</div>
            )}
            {canVisit && (
              <button
                type="button"
                className={`${s.btn} ${lead.visitDate ? '' : s.btnPrimary} ${s.btnBlock}`}
                onClick={() => setVisitOpen(true)}
              >
                {lead.visitDate ? t('plan.visitChange') : t('plan.visitSet')}
              </button>
            )}
          </section>

          <section className={`${s.card} ${s.kv}`}>
            <div className={s.kvItem}>
              <span className={s.kvLabel}>{t('plan.col.phone')}</span>
              <span className={s.kvValue}>{phone ? formatPhone(phone) : t('plan.noPhone')}</span>
            </div>
            <div className={s.kvItem}>
              <span className={s.kvLabel}>{t('plan.from')}</span>
              <span className={s.kvValue}>{from || t('plan.noAddr')}</span>
            </div>
            <div className={s.kvItem}>
              <span className={s.kvLabel}>{t('plan.to')}</span>
              <span className={s.kvValue}>{to || t('plan.noAddr')}</span>
            </div>
            <div className={s.kvRow}>
              <div className={s.kvItem}>
                <span className={s.kvLabel}>{t('plan.col.received')}</span>
                <span className={s.kvValue}>{lead.receivedDate}</span>
              </div>
              <div className={s.kvItem}>
                <span className={s.kvLabel}>{t('plan.col.move')}</span>
                <span className={s.kvValue}>{lead.moveDate ?? '-'}</span>
              </div>
            </div>
            {lead.customerRequest && (
              <div className={s.kvItem}>
                <span className={s.kvLabel}>{t('plan.request')}</span>
                <span className={s.kvValue}>{lead.customerRequest}</span>
              </div>
            )}
            {(lead.productNote || lead.partnerName) && (
              <div className={s.kvItem}>
                <span className={s.kvLabel}>{t('plan.productNote')}</span>
                <span className={s.kvValue}>
                  {[lead.partnerName, lead.productNote].filter(Boolean).join('\n')}
                </span>
              </div>
            )}
            {lead.owner && (
              <div className={s.kvItem}>
                <span className={s.kvLabel}>{t('plan.owner')}</span>
                <span className={s.kvValue}>
                  {lead.owner.name}
                  {lead.owner.phone ? ` · ${formatPhone(lead.owner.phone)}` : ''}
                </span>
              </div>
            )}
            {lead.status === 'CANCELED' && (
              <div className={s.kvItem}>
                <span className={s.kvLabel}>{t('plan.canceledNote')}</span>
                <span className={s.kvValue}>
                  {[lead.cancelKind, lead.cancelReason].filter(Boolean).join(' · ')}
                </span>
              </div>
            )}
          </section>
        </div>

        <section className={`${s.card} ${s.estimate}`}>
          {est ? (
            <>
              <StepTabs steps={STEPS} value={tab} onChange={setTab} dirty={dirty} />
              <div className={s.estimatePanel} hidden={tab !== 'basic'}>
                <BasicTab {...tabProps} onDirtyChange={dirtyHandlers.basic} />
              </div>
              <div className={s.estimatePanel} hidden={tab !== 'items'}>
                <ItemsTab {...tabProps} onDirtyChange={dirtyHandlers.items} />
              </div>
              <div className={s.estimatePanel} hidden={tab !== 'options'}>
                <OptionsTab {...priceProps} onDirtyChange={dirtyHandlers.options} />
              </div>
              <div className={s.estimatePanel} hidden={tab !== 'summary'}>
                <SummaryTab {...priceProps} onDirtyChange={dirtyHandlers.summary} />
                <div className={s.docActions} style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className={s.btn}
                    onClick={() =>
                      void openDocument(`/estimates/${est.id}/document`).catch((e) =>
                        toast({
                          type: 'error',
                          title: e instanceof ApiError ? e.message : t('est.docError'),
                        }),
                      )
                    }
                  >
                    <FileText size={20} />
                    {t('plan.viewDoc')}
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      className={`${s.btn} ${s.btnPrimary}`}
                      onClick={() => setSendOpen(true)}
                    >
                      <Send size={20} />
                      {est.meta.sentAt || est.meta.signedAt
                        ? t('plan.resendDoc')
                        : t('plan.sendDoc')}
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : estError ? (
            <div className={s.empty}>
              <div className={s.emptyTitle}>{t('plan.estimateOpenFailed')}</div>
              <div className={s.muted}>{estError}</div>
              <button
                type="button"
                className={`${s.btn} ${s.btnPrimary}`}
                onClick={() => void loadEstimate()}
              >
                {t('plan.retry')}
              </button>
            </div>
          ) : (
            <PageSkeleton />
          )}
        </section>
      </div>

      {visitOpen && (
        <VisitSheet
          lead={lead}
          onClose={() => setVisitOpen(false)}
          onSaved={(next) => {
            setLead(next);
            patch(next);
            setVisitOpen(false);
            // 기본정보 탭의 방문일도 새 값으로
            void loadEstimate();
          }}
        />
      )}
      {est && (
        <SendEstimateModal
          open={sendOpen}
          onClose={() => setSendOpen(false)}
          data={est}
          dirty={anyDirty}
          onSent={() => {
            void loadEstimate();
            void loadLead().catch(() => undefined);
          }}
        />
      )}
    </>
  );
}
