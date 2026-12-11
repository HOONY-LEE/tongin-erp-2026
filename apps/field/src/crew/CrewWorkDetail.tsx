import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, MapPin, Phone } from 'lucide-react';
import { api, ApiError } from '@web/lib/api';
import { formatPhone } from '@web/lib/phone';
import { useAuth } from '@web/auth/AuthContext';
import { ConfirmModal, PageSkeleton, useToast } from '@web/components/ui';
import { ACCESS_LABEL } from '@web/i18n/codes';
import {
  HANDLING_LABEL,
  formatDay,
  type FieldLine,
  type FieldWorkOrderDetail as Detail,
} from '@web/field/fieldTypes';
import { FieldPhotos, type PhotoCounts } from '@web/field/FieldPhotos';
import { useCrew } from './CrewData';
import { WORK_COLOR, directionsLink, workStatusLabel } from './crewTypes';
import s from '../planner.module.css';

const ACCESS_TEXT: Record<string, string> = ACCESS_LABEL;

/**
 * 작업지시서 — 현장에서 이 화면 하나로 일이 되게.
 * 태블릿 가로는 왼쪽에 고객·주소·작업 지시, 오른쪽에 사진·물품. 시작·완료는 아래에 크게 고정.
 */
export default function CrewWorkDetail() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { can } = useAuth();
  const { reload } = useCrew();
  const [d, setD] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [counts, setCounts] = useState<PhotoCounts | null>(null);
  const [askNoPhoto, setAskNoPhoto] = useState(false);

  const load = useCallback(async () => {
    try {
      setD(await api<Detail>(`/field/work-orders/${id}`));
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('plan.loadFailed') });
    } finally {
      setLoading(false);
    }
  }, [id, toast, t]);

  useEffect(() => {
    setLoading(true);
    setD(null);
    void load();
  }, [load]);

  const act = async (kind: 'start' | 'complete') => {
    setAskNoPhoto(false);
    setActing(true);
    try {
      const res = await api<{ noAfterPhotos?: boolean }>(`/field/work-orders/${id}/${kind}`, {
        method: 'POST',
      });
      toast({
        type: 'success',
        title:
          kind === 'start'
            ? t('misc2.started')
            : res?.noAfterPhotos
              ? t('misc2.doneNoPhoto')
              : t('misc2.done'),
      });
      await load();
      void reload();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('misc2.processFailed') });
    } finally {
      setActing(false);
    }
  };

  if (!d) return loading ? <PageSkeleton /> : null;

  const digits = d.customerPhone?.replace(/\D/g, '') ?? '';
  const open = d.status === 'ASSIGNED' || d.status === 'IN_PROGRESS';
  const canAct = open && can('WORK_ORDER.UPDATE');
  const allLines = [...d.zones.flatMap((z) => z.lines), ...d.looseLines];
  const onMain = () => {
    if (d.status === 'ASSIGNED') void act('start');
    else if (counts?.AFTER === 0) setAskNoPhoto(true);
    else void act('complete');
  };

  return (
    <>
      <div className={s.detailHead}>
        <button
          type="button"
          className={`${s.iconBtn} ${s.tabletUp}`}
          onClick={() => navigate('/works')}
          aria-label={t('plan.back')}
        >
          <ChevronLeft size={26} />
        </button>
        <h1 className={s.detailName}>{d.customerName || '-'}</h1>
        <span className={s.badge} style={{ background: WORK_COLOR[d.status] ?? '#7c8ba1' }}>
          {workStatusLabel(d.status)}
        </span>
        <span className={s.spacer} />
        <span className={s.detailNo}>
          {formatDay(d.scheduledDate)} · {d.workNo}
        </span>
      </div>

      <div className={s.detailGrid} style={canAct ? { paddingBottom: 84 } : undefined}>
        <div className={s.detailSide}>
          {/* 이사 날 고객에게 바로 전화 — 작업팀은 현장에서 꼭 필요하다 */}
          <a
            className={`${s.btn} ${s.btnPrimary} ${s.btnBlock}`}
            href={digits ? `tel:${digits}` : undefined}
            aria-disabled={!digits}
            style={{ minHeight: 56 }}
          >
            <Phone size={20} />
            {t('plan.crew.call')} {d.customerPhone ? formatPhone(d.customerPhone) : ''}
          </a>

          <section className={`${s.card} ${s.kv}`}>
            <Place
              label={t('plan.from')}
              addr={d.fromAddr}
              detail={d.fromAddrDetail}
              lat={d.fromLat}
              lng={d.fromLng}
              pyeong={d.fromPyeong}
              access={d.fromAccess}
              accessNote={d.fromAccessNote}
            />
            <div className={s.hr} />
            <Place
              label={t('plan.to')}
              addr={d.toAddr}
              detail={d.toAddrDetail}
              lat={d.toLat}
              lng={d.toLng}
              pyeong={d.toPyeong}
              access={d.toAccess}
              accessNote={d.toAccessNote}
            />
          </section>

          {d.workInstructions && (
            <section className={`${s.card} ${s.kv}`}>
              <span className={s.kvLabel}>{t('misc2.instructions')}</span>
              <span className={s.kvValue} style={{ fontWeight: 500, lineHeight: 1.6 }}>
                {d.workInstructions}
              </span>
            </section>
          )}

          {d.assignments.length > 0 && (
            <section className={`${s.card} ${s.kv}`}>
              <span className={s.kvLabel}>{t('misc2.assignment')}</span>
              <div className={s.crewNames}>
                {d.assignments.map((a) => (
                  <span key={a.id} className={s.crewName}>
                    {a.name}
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className={s.detailSide}>
          <FieldPhotos
            workOrderId={d.id}
            editable={open}
            initialKind={
              d.status === 'DONE' ? 'AFTER' : d.status === 'IN_PROGRESS' ? 'AFTER' : 'BEFORE'
            }
            onCounts={setCounts}
          />

          <section className={s.card}>
            <div className={s.sectionHead}>
              <h2 className={s.sectionTitle}>
                {t('misc2.itemsTotal', { v0: allLines.length, v1: d.totalCbm })}
              </h2>
            </div>
            {allLines.length === 0 ? (
              <span className={s.muted}>{t('misc2.noItems')}</span>
            ) : (
              <div className={s.kv}>
                {d.zones.map((z) => (
                  <div key={z.id} className={s.kvItem}>
                    <span className={s.kvLabel}>{z.name}</span>
                    <LineList lines={z.lines} />
                  </div>
                ))}
                {d.looseLines.length > 0 && <LineList lines={d.looseLines} />}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* 시작·완료 — 장갑 낀 손으로도 누르게 크게, 화면 아래에 고정(폰은 아래 탭 위) */}
      {canAct && (
        <div className={s.actionBar}>
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary} ${s.btnBlock}`}
            disabled={acting}
            onClick={onMain}
          >
            {d.status === 'ASSIGNED' ? t('misc2.start') : t('misc2.complete')}
          </button>
        </div>
      )}

      <ConfirmModal
        open={askNoPhoto}
        title={t('misc2.complete')}
        message={t('misc2.noAfterPhotoQ')}
        confirmLabel={t('misc2.complete')}
        busy={acting}
        onConfirm={() => void act('complete')}
        onClose={() => setAskNoPhoto(false)}
      />
    </>
  );
}

function Place({
  label,
  addr,
  detail,
  lat,
  lng,
  pyeong,
  access,
  accessNote,
}: {
  label: string;
  addr: string | null;
  detail: string | null;
  lat: number | null;
  lng: number | null;
  pyeong: string | null;
  access: string;
  accessNote: string | null;
}) {
  const { t } = useTranslation();
  return (
    <div className={s.kvItem} style={{ gap: 6 }}>
      <span className={s.kvLabel} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {label}
        {pyeong && (
          <span className={s.muted}>
            {pyeong}
            {t('misc2.pyeong')}
          </span>
        )}
        {access !== 'NONE' && (
          <span
            className={s.badge}
            style={{ background: access === 'ELEVATOR' ? '#16a34a' : '#d97706' }}
          >
            {ACCESS_TEXT[access] ?? access}
            {access === 'ETC' && accessNote ? ` · ${accessNote}` : ''}
          </span>
        )}
      </span>
      <span className={s.kvValue}>
        {addr ? `${addr}${detail ? ` ${detail}` : ''}` : `${label} ${t('misc2.notEntered')}`}
      </span>
      {addr && (
        <a
          className={s.btn}
          href={directionsLink(addr, lat, lng)}
          target="_blank"
          rel="noreferrer"
          style={{ alignSelf: 'flex-start', minHeight: 44 }}
        >
          <MapPin size={18} />
          {t('misc2.directions')}
        </a>
      )}
    </div>
  );
}

function LineList({ lines }: { lines: FieldLine[] }) {
  const { t } = useTranslation();
  return (
    <div className={s.lines}>
      {lines.map((l) => (
        <div key={l.id} className={s.line}>
          <span className={s.lineName}>
            {l.itemName}
            {l.memo ? <span className={s.muted}> · {l.memo}</span> : null}
          </span>
          {l.handling !== 'CARRY' && (
            <span className={s.badge} style={{ background: '#d97706' }}>
              {l.handlingName ?? HANDLING_LABEL[l.handling] ?? l.handling}
            </span>
          )}
          <span className={s.lineQty}>
            {Number(l.qty)}
            {t('misc2.countSuffix')}
          </span>
        </div>
      ))}
    </div>
  );
}
