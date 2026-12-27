import { useTranslation } from 'react-i18next';
import { useMemo, useState, type ReactNode } from 'react';
import { priceRequested } from './priceRequest';
import { summarizeVolume } from '@tongin/shared';
import { api, ApiError } from '../../lib/api';
import { Button, SegmentedControl, useToast } from '../ui';
import { SaveBar, UnitField } from './parts';
import { DistanceCard, distanceSurcharge } from './DistanceCard';
import { useTabForm } from './useTabForm';
import { toNum, won, type EstimateDetailData, type TabProps } from './types';
import styles from './estimate.module.css';
import { fs } from '../../lib/fontScale';
import { VOLUME_UNIT_LABEL } from '../../i18n/codes';

interface AmountForm {
  moveAmount: string;
  vatMode: string;
  vatAmount: string;
  depositAmount: string;
  balanceAmount: string;
}
const num = (v: string | number | null) => (v == null || !Number(v) ? '' : String(Number(v)));
const derive = (d: EstimateDetailData): AmountForm => ({
  moveAmount: num(d.moveAmount),
  vatMode: d.vatMode,
  vatAmount: num(d.vatAmount),
  depositAmount: num(d.depositAmount),
  balanceAmount: num(d.balanceAmount),
});

function Line({ label, value, strong }: { label: ReactNode; value: string; strong?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '6px 0' }}>
      <span style={{ flex: 1, color: 'var(--ark-color-text-secondary)' }}>{label}</span>
      <span style={{ fontWeight: strong ? 800 : 600, fontSize: strong ? 20 : undefined }}>
        {value}
      </span>
    </div>
  );
}

/**
 * 4. 견적·계약서 — 옵션 가격을 모아 보고 이사비용·부가세·계약금·잔금을 정한다.
 * 총비용은 입력값으로 바로 미리 보여주고, 저장하면 서버가 같은 규칙으로 다시 계산한다.
 */
export function SummaryTab({ data, canEdit, onSaved, onDirtyChange, lockedReason }: TabProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { form, setForm, dirty, reset, accept } = useTabForm(data, derive, onDirtyChange);
  const [saving, setSaving] = useState(false);

  const unit = data.volumeUnit ?? 'CBM';
  const isTon = unit === 'TON';
  // 톤 견적은 물품을 '개'로 세고 전체 톤은 물품정보 합계에서 적은 값
  const unitText = VOLUME_UNIT_LABEL[unit];
  const itemText = isTon ? t('est.ea') : unitText;
  const tonTotal = Number(data.totalTon ?? 0);
  const volume = useMemo(
    () =>
      summarizeVolume(data.lines, {
        unit,
        buckets: Object.fromEntries(data.moveCatalog.handlings.map((h) => [h.code, h.bucket])),
      }),
    [data.lines, data.moveCatalog, unit],
  );
  // 이사물량 단가(상품 구성에서 정한 CBM·톤당 단가) — 이사비용 참고값
  const volumeDef = data.optionCatalog.find((d) => d.kind === 'VOLUME' && d.role !== null);
  const unitPrice = Number(volumeDef?.bundlePrice ?? 0);
  const basis = isTon ? tonTotal : volume.total;
  const suggested = Math.round(basis * unitPrice);
  const distFee = distanceSurcharge(
    data.distanceKm == null ? null : Number(data.distanceKm),
    data.distanceRule,
  );
  const optionTotal = data.addons.reduce((s, a) => s + Number(a.amount || 0), 0);
  const included = form.vatMode === 'INCLUDED';
  const total = toNum(form.moveAmount) + optionTotal + (included ? toNum(form.vatAmount) : 0);
  const deposit = toNum(form.depositAmount);
  const balanceGap =
    form.depositAmount !== '' && form.balanceAmount !== ''
      ? deposit + toNum(form.balanceAmount) - total
      : 0;

  const set = <K extends keyof AmountForm>(k: K, v: AmountForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = async (quiet = false): Promise<boolean> => {
    setSaving(true);
    try {
      const n = (v: string) => (v === '' ? undefined : toNum(v));
      const next = await api<EstimateDetailData>(`/estimates/${data.id}/amounts`, {
        method: 'PUT',
        body: JSON.stringify({
          moveAmount: n(form.moveAmount),
          vatMode: form.vatMode,
          vatAmount: included ? n(form.vatAmount) : undefined,
          depositAmount: n(form.depositAmount),
          balanceAmount: n(form.balanceAmount),
        }),
      });
      // 계약이 있는 견적의 금액 변경(담당자) — 바로 고치지 않고 결재를 올렸다
      const requested = priceRequested(next);
      // 금액 저장 응답은 견적 본문만 돌려준다 — 화면이 쓰는 상세(메타 포함)로 다시 읽는다
      const fresh =
        !requested && next.meta ? next : await api<EstimateDetailData>(`/estimates/${data.id}`);
      accept(fresh);
      onSaved(fresh);
      if (requested) toast({ type: 'info', title: requested });
      else if (!quiet) toast({ type: 'success', title: t('est.amountSaved') });
      return true;
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('est.saveFailed') });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className={styles.panel}>
        <h3 className={styles.panelTitle}>
          {t('est.vol.title')} <span className={styles.sub}>/Volume</span>
        </h3>
        <div className={[styles.volGrid, styles.volGrid4].join(' ')}>
          {(
            [
              [t('est.vol.moving'), volume.moving],
              [t('est.vol.transit'), volume.transit],
              [t('est.vol.discard'), volume.discard],
              [isTon ? t('est.tonTotal') : t('est.vol.total'), isTon ? tonTotal : volume.total],
            ] as const
          ).map(([label, v], i) => (
            <div key={label} className={[styles.volCard, i === 3 ? styles.volTotal : ''].join(' ')}>
              <div className={styles.infoLabel}>{label}</div>
              <div className={styles.volValue} style={{ fontSize: fs(18) }}>
                {v} <span className={styles.unit}>{i === 3 ? unitText : itemText}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.panel}>
        <h3 className={styles.panelTitle}>
          {t('est.optCost')} <span className={styles.sub}>/Option</span>
        </h3>
        {data.addons.length === 0 ? (
          <div className={styles.sub}>{t('est.noOptStep')}</div>
        ) : (
          <>
            {data.addons.map((a) => (
              <Line
                key={a.id}
                label={
                  <>
                    {a.name}
                    {a.serviceDate && (
                      <span className={styles.sub}>
                        {' '}
                        {t('est.reqDate')} {a.serviceDate.slice(0, 10)}
                      </span>
                    )}
                    {a.memo && <span className={styles.sub}> · {a.memo}</span>}
                  </>
                }
                value={won(a.amount)}
              />
            ))}
            <div style={{ borderTop: '1px solid var(--ark-color-border)', marginTop: 4 }}>
              <Line label={t('est.optTotal')} value={won(optionTotal)} />
            </div>
          </>
        )}
      </div>

      <div className={styles.panel} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h3 className={styles.panelTitle} style={{ marginBottom: 0 }}>
          {t('est.amount')} <span className={styles.sub}>/Amount</span>
        </h3>
        <DistanceCard data={data} compact />
        <div className={styles.row2}>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{t('est.moveCostLabel')}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ flex: 1 }}>
                <UnitField
                  value={form.moveAmount}
                  unit="원"
                  ariaLabel={t('est.moveCost')}
                  disabled={!canEdit}
                  placeholder={suggested ? String(suggested) : '0'}
                  onChange={(v) => set('moveAmount', v)}
                />
              </div>
              {canEdit && suggested > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => set('moveAmount', String(suggested))}
                >
                  {t('est.volXPrice')}
                </Button>
              )}
              {canEdit && distFee > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  title={t('est.addDistTip', { v0: won(distFee) })}
                  onClick={() => set('moveAmount', String(toNum(form.moveAmount) + distFee))}
                >
                  {t('est.addDist')}
                </Button>
              )}
            </div>
            {unitPrice > 0 && (
              <span className={styles.sub}>
                {t('est.vol.total')} {basis}
                {unitText} × {unitText}
                {t('est.per')} {won(unitPrice)} = {won(suggested)}
              </span>
            )}
          </div>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{t('est.vat')}</span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <SegmentedControl
                value={form.vatMode}
                onChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    vatMode: v,
                    vatAmount: v === 'EXCLUDED' ? '' : f.vatAmount,
                  }))
                }
                options={[
                  { value: 'EXCLUDED', label: t('est.vatEx') },
                  { value: 'INCLUDED', label: t('est.vatIn') },
                ]}
                size="sm"
                disabled={!canEdit}
              />
              {included && (
                <div style={{ flex: 1 }}>
                  <UnitField
                    value={form.vatAmount}
                    unit="원"
                    ariaLabel={t('est.vatAmount')}
                    disabled={!canEdit}
                    placeholder={String(Math.round((toNum(form.moveAmount) + optionTotal) * 0.1))}
                    onChange={(v) => set('vatAmount', v)}
                  />
                </div>
              )}
            </div>
            {included && !form.vatAmount && <span className={styles.sub}>{t('est.vatHint')}</span>}
          </div>
        </div>

        <div className={styles.volCard + ' ' + styles.volTotal}>
          <Line
            label={t('est.totalOf', { v0: included ? t('est.vatInSuffix') : '' })}
            value={won(total)}
            strong
          />
        </div>

        <div className={styles.row2}>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{t('est.deposit')}</span>
            <UnitField
              value={form.depositAmount}
              unit="원"
              ariaLabel={t('est.deposit')}
              disabled={!canEdit}
              onChange={(v) => set('depositAmount', v)}
            />
          </div>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{t('est.balance')}</span>
            {/* 좁은 화면(폰·태블릿 세로)에서는 '총비용−계약금' 단추가 아래 줄로 내려간다 */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 140px', minWidth: 0 }}>
                <UnitField
                  value={form.balanceAmount}
                  unit="원"
                  ariaLabel={t('est.balance')}
                  disabled={!canEdit}
                  placeholder={deposit ? String(Math.max(0, total - deposit)) : '0'}
                  onChange={(v) => set('balanceAmount', v)}
                />
              </div>
              {canEdit && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => set('balanceAmount', String(Math.max(0, total - deposit)))}
                >
                  {t('est.totalMinusDeposit')}
                </Button>
              )}
            </div>
          </div>
        </div>
        {balanceGap !== 0 && (
          <div style={{ fontSize: fs(13), color: 'var(--ark-color-warning-600, #d97706)' }}>
            {t('est.gap1')} {won(Math.abs(balanceGap))}{' '}
            {balanceGap > 0 ? t('est.gapMore') : t('est.gapLess')}
            {t('est.gap2')}
            {t('est.gap3')}
          </div>
        )}
      </div>

      {/* 견적서·현장 사진 올리기(EstimateFiles)는 잠시 뺌 — 나중에 따로 추가 계약으로 다시 붙일 기능.
          부품·서버는 그대로 두었으니 이 자리에 <EstimateFiles estimateId={data.id} canEdit={canEdit || !!lockedReason} /> 를 다시 넣으면 된다 */}

      <SaveBar
        step="summary"
        lockedReason={lockedReason}
        dirty={dirty}
        saving={saving}
        canEdit={canEdit}
        onSave={save}
        onReset={reset}
      />
    </div>
  );
}
