import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { CalendarClock, ChevronLeft, FileText, X } from 'lucide-react';
import i18n from '@web/i18n';
import { api, ApiError } from '@web/lib/api';
import { useAuth } from '@web/auth/AuthContext';
import { ConfirmModal, DatePicker, useToast } from './ui';
import { StepTabs, type StepDef } from '@web/components/estimate/parts';
import { BasicTab } from '@web/components/estimate/BasicTab';
import { ItemsTab } from '@web/components/estimate/ItemsTab';
import { ContractMaker, OldDocsSheet, PaperSheet, useOldDocs } from './ContractMaker';
import { DocPreview } from '@web/components/estimate/doc/DocPreview';
import { MemoFab } from './MemoFab';
import { usePhoneTitle, useShell } from './AppShell';
import { readDraft, writeDraft } from '@web/components/estimate/draft';
import { AutoSaveProvider, useAutoSaveHost } from '@web/components/estimate/autoSave';
import { useUnitPref } from './unitPref';
import { EstimateSkeleton } from '@web/components/estimate/EstimateSkeleton';
import { CorpEstimate } from '@web/components/estimate/corp/CorpEstimate';
import { OptionsTab } from '@web/components/estimate/OptionsTab';
import { SummaryTab } from '@web/components/estimate/SummaryTab';
import type { EstimateDetailData } from '@web/components/estimate/types';
import { LegacyRecord } from '@web/components/lead/LegacyRecord';
import { usePlanner } from './PlannerData';
import {
  STATUS_COLOR,
  statusKey,
  statusLabel,
  todayKey,
  visitShort,
  type PlannerLeadDetail as Detail,
} from './plannerTypes';
import s from './planner.module.css';

/** 견적서 작성 순서 — CS works·옛 플래너 앱과 같은 4단계 */
const STEPS: StepDef[] = [
  { key: 'basic', label: i18n.t('est.tab.basic'), short: i18n.t('est.tabShort.basic') },
  { key: 'items', label: i18n.t('est.tab.items'), short: i18n.t('est.tabShort.items') },
  { key: 'options', label: i18n.t('est.tab.options'), short: i18n.t('est.tabShort.options') },
  { key: 'summary', label: i18n.t('est.tab.summary'), short: i18n.t('est.tabShort.summary') },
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
          <DatePicker
            value={date}
            min={lead.visitDate && lead.visitDate < todayKey() ? undefined : todayKey()}
            onChange={setDate}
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
  const { can, user } = useAuth();
  const { patch } = usePlanner();
  const [lead, setLead] = useState<Detail | null>(null);
  const [est, setEst] = useState<EstimateDetailData | null>(null);
  const [estError, setEstError] = useState<string | null>(null);
  /** 옛 CS에서 끝난 접수 — 새 시스템에 견적이 없다 */
  const [oldOnly, setOldOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [visitOpen, setVisitOpen] = useState(false);
  const [panel, setPanel] = useState<'old' | 'paper' | 'make' | null>(null);
  /** 보고 있는 계약서 — /estimates/:id 뒤 주소 */
  const [docPath, setDocPath] = useState<string | null>(null);
  const oldDocs = useOldDocs(est);
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const unitPref = useUnitPref();
  const [params, setParams] = useSearchParams();
  // 폰 위쪽 줄 — 메뉴 이름 대신 고객명(접수번호)
  usePhoneTitle(lead ? lead.customerName || '-' : '', lead?.leadNo);
  // 기업이전 목록에서 왔으면 그 목록으로 돌아간다
  const { state: navState } = useLocation();
  const backTo = (navState as { from?: string } | null)?.from === '/corp' ? '/corp' : '/leads';
  const tab = (STEPS.find((x) => x.key === params.get('tab'))?.key ?? 'basic') as StepKey;
  const setTab = (key: string) => setParams({ tab: key }, { replace: true, state: navState });

  // 단계를 옮기거나 화면을 나갈 때 저절로 저장한다.
  // 계약 뒤 금액 변경만은 결재로 올라갈 수 있어 단추를 눌러 반영한다(SaveBar의 confirm)
  const autoOn = !!est;
  /** 끊긴 채 열어 이 기기에 받아 둔 견적을 보는 중 */
  const [copy, setCopy] = useState(false);
  /** 다시 연결돼 새 견적을 받으면 단계를 새로 그린다 — 보관한 입력을 새 값과 견주어 되살리게 */
  const [round, setRound] = useState(0);
  const finished = !!lead && ['DONE', 'CANCELED', 'UNCLOSED'].includes(lead.status);
  const {
    value: auto,
    flush,
    hasUnsaved,
    needsConfirm,
    discard,
    down,
    checkLink,
  } = useAutoSaveHost(autoOn, {
    paused: copy,
    active: params.get('tab') ?? 'basic',
    draftKey:
      est && user && can('ESTIMATE.UPDATE') && !finished ? `${user.userId}.${est.id}` : null,
  });
  const [leaveAsk, setLeaveAsk] = useState<{ answer: (leave: boolean) => void } | null>(null);
  const { guard, go } = useShell();
  useEffect(() => {
    guard.current = async () => {
      if (autoOn) await flush();
      if (!hasUnsaved()) return true;
      return new Promise((answer) => setLeaveAsk({ answer }));
    };
    return () => {
      guard.current = null;
    };
  }, [guard, autoOn, flush, hasUnsaved]);
  // 단계를 옮기면 맨 위부터 — 탭이 위에 고정돼 있어 내려간 자리에 남지 않게
  const shownTab = params.get('tab');
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [shownTab]);
  /** 견적서를 보거나 보내기 전에 — 적던 내용이 견적서에 들어가게 */
  const saveFirst = async (then: () => void) => {
    if (autoOn && (await flush())) {
      if (down) toast({ type: 'warning', title: t('plan.offlineDoc') });
      else if (needsConfirm()) toast({ type: 'warning', title: t('est.moneyAsk') });
      return;
    }
    then();
  };

  const loadLead = useCallback(async () => {
    const next = await api<Detail>(`/planner/leads/${id}`);
    setLead(next);
    patch(next);
    return next;
  }, [id, patch]);

  const shown = useRef<{ id: string | undefined; copy: boolean } | null>(null);
  const estIdKey = `${user?.userId}.estimateOf.${id}`;
  const loadEstimate = useCallback(async () => {
    try {
      // 접수의 견적(없으면 만들어서) — CS works '접수 상세 = 견적서'와 같은 견적
      const { estimateId } = await api<{ estimateId: string | null }>(`/estimates/for-lead/${id}`, {
        method: 'POST',
      });
      setOldOnly(!estimateId);
      if (!estimateId) return;
      const fresh = await api<EstimateDetailData>(`/estimates/${estimateId}`);
      writeDraft(estIdKey, null, estimateId);
      setEst(fresh);
      setEstError(null);
      if (shown.current?.copy) setRound((n) => n + 1);
      shown.current = { id, copy: false };
      setCopy(false);
    } catch (e) {
      const lost = e instanceof ApiError && ['OFFLINE', 'NETWORK', 'BAD_RESPONSE'].includes(e.code);
      if (lost && shown.current?.id === id) return; // 보고 있던 견적을 그대로 둔다
      const known = lost ? readDraft<string>(estIdKey)?.form : null;
      if (known) {
        try {
          // 끊긴 채 열었다 — 전에 열어 본 견적이면 이 기기에 받아 둔 것을 보여 준다(sw.js)
          setEst(await api<EstimateDetailData>(`/estimates/${known}`));
          setEstError(null);
          shown.current = { id, copy: true };
          setCopy(true);
          void checkLink();
          return;
        } catch {
          // 받아 둔 것이 없다 — 아래 안내로
        }
      }
      setEstError(e instanceof ApiError ? e.message : t('plan.estimateOpenFailed'));
    }
  }, [id, t, estIdKey, checkLink]);

  // 받아 둔 견적을 보는 동안 — 연결되면 새로 받는다
  useEffect(() => {
    if (!copy) return;
    const timer = setInterval(() => void loadEstimate(), 8000);
    return () => clearInterval(timer);
  }, [copy, loadEstimate]);
  // 새로 받아 되살린 입력은 바로 저장한다(되살리기가 끝난 뒤에)
  useEffect(() => {
    if (!round) return;
    const timer = setTimeout(() => void flush('hide'), 1000);
    return () => clearTimeout(timer);
  }, [round, flush]);

  useEffect(() => {
    let alive = true;
    shown.current = null;
    setCopy(false);
    setLoading(true);
    setLead(null);
    setEst(null);
    setEstError(null);
    setOldOnly(false);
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

  // 끊긴 채 열어 견적을 못 받았으면 — 다시 연결될 때 저절로 불러온다
  useEffect(() => {
    if (!estError) return;
    const again = () => void loadEstimate();
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [estError, loadEstimate]);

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

  // 기업이전 목록에서 왔으면 3단계 — 단계 탭 자리를 처음부터 맞춘다
  const waiting = <EstimateSkeleton steps={backTo === '/corp' ? 3 : 4} />;
  if (!lead) return loading ? <section className={s.estimate}>{waiting}</section> : null;
  // 폰은 이름 줄이 없다 — 견적을 불러오는 동안에도(잠깐 보였다 사라지지 않게). 견적이 없는 접수만 보인다
  const noEstimate = !!estError || oldOnly;
  const headClass = noEstimate ? '' : s.headTablet;

  const canEdit = can('ESTIMATE.UPDATE') && !finished;
  const canVisit = can('LEAD.UPDATE') && !finished;

  // 기본정보 탭에서 방문일·이사일·주소를 고치면 왼쪽 요약도 같이 맞춘다
  const onSaved = (next: EstimateDetailData) => {
    setEst((e) => (e?.id === next.id ? next : e));
    void loadLead().catch(() => undefined);
  };
  const tabProps = { data: est as EstimateDetailData, canEdit, onSaved };
  // 고객이 서명한 견적은 금액·상품을 바꾸지 않는다 — 서버도 막는다
  const signedLock = est?.meta.signedAt ? t('est.signedLocked') : undefined;
  const priceProps = { ...tabProps, canEdit: canEdit && !signedLock, lockedReason: signedLock };

  /** 계약서 만들기 — 적던 내용이 계약서에 들어간 뒤에 연다 */
  const openPanel = (p: 'make' | 'paper') =>
    void saveFirst(() => {
      if (hasUnsaved()) toast({ type: 'warning', title: t('plan.ct.saveFirst') });
      else setPanel(p);
    });
  // 계약서 단추 — 마지막 단계에서 화면 아래에 고정(가정이사 4단계, 기업이전 산출내역서)
  const docActions = est && (
    <div className={s.contractBar}>
      {oldDocs.docs && (
        <button type="button" className={s.btn} onClick={() => setPanel('old')}>
          {t('plan.ct.old')}
        </button>
      )}
      {canEdit ? (
        <>
          <button type="button" className={s.btn} onClick={() => openPanel('paper')}>
            {t('plan.ct.paper')}
          </button>
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary} ${s.contractMain}`}
            onClick={() => openPanel('make')}
          >
            {t('plan.ct.make')}
          </button>
        </>
      ) : (
        <button type="button" className={s.btn} onClick={() => setDocPath('/document')}>
          <FileText size={20} />
          {t('plan.viewDoc')}
        </button>
      )}
    </div>
  );
  const barOn = !!est && params.get('tab') === (est.estimateForm === 'B2B' ? 'cost' : 'summary');

  // 상담(방문) 예약 — 예약 전엔 '방문 예약 잡기' 단추, 예약 뒤엔 날짜만(눌러서 바꾸기)
  const visitChip = lead.visitDate ? (
    canVisit ? (
      <button
        type="button"
        className={s.visitWhen}
        onClick={() => setVisitOpen(true)}
        aria-label={`${t('plan.visitChange')} — ${visitShort(lead)}`}
      >
        <CalendarClock size={16} aria-hidden />
        {visitShort(lead)}
      </button>
    ) : (
      <span className={s.visitWhen}>
        <CalendarClock size={16} aria-hidden />
        {visitShort(lead)}
      </span>
    )
  ) : (
    canVisit && (
      <button
        type="button"
        className={`${s.btn} ${s.btnPrimary} ${s.visitBtn}`}
        onClick={() => setVisitOpen(true)}
      >
        {t('plan.visitSet')}
      </button>
    )
  );
  const requests = (lead.customerRequest || lead.productNote) && (
    <div className={s.requestBox}>
      {lead.customerRequest && (
        <div>
          <b>{t('est.customerRequest')}</b>
          <p>{lead.customerRequest}</p>
        </div>
      )}
      {lead.productNote && (
        <div>
          <b>{t('plan.productNote')}</b>
          <p>{lead.productNote}</p>
        </div>
      )}
    </div>
  );
  /** 폰·태블릿 — 방문 예약은 기본정보 맨 위, 고객 요청사항은 맨 아래 */
  const phoneVisit = visitChip && (
    <div className={s.phoneVisit}>
      <b>{t('plan.visitTitle')}</b>
      {visitChip}
    </div>
  );
  /** 가정이사는 기본정보 회색 칸 안(계약담당자 옆)에 */
  const visitCell = visitChip && (
    <div className={s.visitCell}>
      <span>{t('plan.visitTitle')}</span>
      {visitChip}
    </div>
  );
  const phoneRequests = requests && <div className={s.phoneBasic}>{requests}</div>;

  return (
    <AutoSaveProvider value={auto}>
      <div className={s.detailWrap} data-bar={barOn || undefined}>
        {/* 폰은 이름 줄 없이 위쪽 줄 바로 아래에 단계 탭 — 이름·상태는 기본정보에 있다 */}
        <div className={`${s.detailHead} ${headClass}`}>
          <button
            type="button"
            className={`${s.iconBtn} ${s.tabletUp}`}
            onClick={() => go(backTo)}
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
          <span className={`${s.detailNo} ${s.tabletUp}`}>{lead.leadNo}</span>
          {/* 상담(방문) 예약은 기본정보 안에 — 견적이 없는 접수만 여기에 */}
          {noEstimate && visitChip}
        </div>
        {lead.status === 'CANCELED' && (
          <div className={s.offline}>
            {t('plan.canceledNote')}:{' '}
            {[lead.cancelKind, lead.cancelReason].filter(Boolean).join(' · ')}
          </div>
        )}

        {/* 상담 때 받은 요청·업체 특이사항은 기본정보 맨 아래에 — 견적이 없는 접수만 여기에 */}
        {noEstimate && requests}
        {est && (
          <MemoFab
            key={est.id}
            estimateId={est.id}
            memo={est.memo}
            onContract={est.estimateForm !== 'B2B'}
            canEdit={can('ESTIMATE.UPDATE')}
            onSaved={(memo) => setEst((e) => e && { ...e, memo })}
          />
        )}

        <section className={`${s.estimate} ${s.withMemoFab}`}>
          {est?.estimateForm === 'B2B' ? (
            // 기업이전 — 옛 '기업이전 견적서'와 같은 3단계(기본정보·물품정보·산출내역서)
            <CorpEstimate
              key={round}
              estimateId={est.id}
              canEdit={canEdit}
              priceLocked={!!signedLock}
              panelClassName={s.estimatePanel}
              basicTop={phoneVisit}
              extra={{ basic: phoneRequests, cost: docActions }}
              onSaved={() => {
                void loadEstimate();
                void loadLead().catch(() => undefined);
              }}
            />
          ) : est ? (
            <>
              <StepTabs
                steps={STEPS}
                value={tab}
                onChange={(k) => auto.move(k, setTab)}
                dirty={dirty}
              />
              <div className={s.estimateBody} key={round}>
                <div className={s.estimatePanel} hidden={tab !== 'basic'}>
                  <BasicTab {...tabProps} visit={visitCell} onDirtyChange={dirtyHandlers.basic} />
                  {phoneRequests}
                </div>
                <div className={s.estimatePanel} hidden={tab !== 'items'}>
                  <ItemsTab {...tabProps} unitPref={unitPref} onDirtyChange={dirtyHandlers.items} />
                </div>
                <div className={s.estimatePanel} hidden={tab !== 'options'}>
                  <OptionsTab
                    {...tabProps}
                    priceLocked={!!signedLock}
                    onDirtyChange={dirtyHandlers.options}
                  />
                </div>
                <div className={s.estimatePanel} hidden={tab !== 'summary'}>
                  <SummaryTab {...priceProps} onDirtyChange={dirtyHandlers.summary} />
                  {docActions}
                </div>
              </div>
            </>
          ) : oldOnly ? (
            <div className={s.muted} style={{ padding: 16 }}>
              {t('oldcs.fieldNoEstimate')}
            </div>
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
            waiting
          )}
          {(est || oldOnly || estError) && (
            <div style={{ marginTop: 14 }}>
              <LegacyRecord leadId={lead.id} />
            </div>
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
      {est && docPath && (
        <DocPreview
          path={`/estimates/${est.id}${docPath}`}
          title={t('plan.viewDoc')}
          date={lead.visitDate ?? lead.receivedDate}
          fileName={[
            t(est.meta.contractNo ? 'plan.ct.docFile' : 'plan.docFile'),
            lead.customerName,
            est.estimateNo,
          ]
            .filter(Boolean)
            .join('_')}
          onClose={() => setDocPath(null)}
        />
      )}
      {est && panel === 'make' && (
        <ContractMaker
          data={est}
          customerName={lead.customerName ?? ''}
          canEdit={canEdit}
          onClose={() => setPanel(null)}
          onUploaded={() => {
            setPanel(null);
            void loadEstimate();
            void loadLead().catch(() => undefined);
          }}
        />
      )}
      {est && panel === 'paper' && (
        <PaperSheet
          data={est}
          papers={oldDocs.docs?.papers ?? 0}
          canEdit={canEdit}
          onClose={() => setPanel(null)}
          onChange={() => void oldDocs.reload()}
          onDone={() => {
            setPanel(null);
            void loadEstimate();
            void loadLead().catch(() => undefined);
          }}
        />
      )}
      {panel === 'old' && oldDocs.docs && (
        <OldDocsSheet
          docs={oldDocs.docs}
          onClose={() => setPanel(null)}
          onOpen={(path) => {
            setPanel(null);
            setDocPath(path);
          }}
          onPaper={() => setPanel('paper')}
        />
      )}
      <ConfirmModal
        open={!!leaveAsk}
        title={t('plan.leaveTitle')}
        message={t('plan.leaveAsk')}
        confirmLabel={t('plan.leaveGo')}
        onConfirm={() => {
          discard();
          leaveAsk?.answer(true);
          setLeaveAsk(null);
        }}
        onClose={() => {
          leaveAsk?.answer(false);
          setLeaveAsk(null);
        }}
      />
    </AutoSaveProvider>
  );
}
