import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil } from 'lucide-react';
import type { FranchiseBranchRow, RoyaltyPlan } from '@tongin/shared';
import { api, ApiError } from '../../lib/api';
import { Button, DatePicker, Input, Modal, useToast, type Column } from '../ui';
import { Select } from '../ui/Select';
import styles from './contractInfo.module.css';

export type ContractPart = Pick<
  FranchiseBranchRow,
  | 'orgUnitId'
  | 'name'
  | 'status'
  | 'contractStart'
  | 'contractEnd'
  | 'daysLeft'
  | 'renewalDue'
  | 'royalty'
  | 'royaltyPlanId'
  | 'royaltyPlanName'
>;

/** 계약 종료일까지 남은 날 — 재계약 때가 되면 주황, 지났으면 빨강. 해지한 곳은 세지 않는다 */
export function DaysLeft({ r }: { r: ContractPart }) {
  const { t } = useTranslation();
  if (r.daysLeft === null || r.status === 'TERMINATED')
    return <span className={styles.none}>-</span>;
  return (
    <span className={r.daysLeft < 0 ? styles.over : r.renewalDue ? styles.soon : undefined}>
      {r.daysLeft < 0
        ? t('fran.overDays', { v0: -r.daysLeft })
        : r.daysLeft === 0
          ? t('fran.endsToday')
          : t('fran.leftDays', { v0: r.daysLeft })}
    </span>
  );
}

/** 가맹점 목록·계약 현황이 같이 쓰는 칸 — 계약 종료일(연필로 고치기)·잔여일·상호이용료 */
export function useContractColumns(onEdit?: (r: ContractPart) => void): Column[] {
  const { t } = useTranslation();
  const of = (r: unknown) => r as ContractPart;
  return [
    {
      title: t('fran.contractEnd'),
      dataIndex: 'contractEnd',
      width: 150,
      render: (r) => (
        <span className={styles.end}>
          {of(r).contractEnd ?? <span className={styles.none}>{t('fran.notSet')}</span>}
          {onEdit && (
            <button
              type="button"
              aria-label={t('fran.editContract')}
              title={t('fran.editContract')}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(of(r));
              }}
            >
              <Pencil size={13} />
            </button>
          )}
        </span>
      ),
      exportValue: (r) => of(r).contractEnd ?? '',
    },
    {
      title: t('fran.daysLeft'),
      dataIndex: 'daysLeft',
      width: 110,
      render: (r) => <DaysLeft r={of(r)} />,
      exportValue: (r) => of(r).daysLeft ?? '',
    },
    {
      title: t('fran.royaltyShort'),
      dataIndex: 'royalty',
      width: 130,
      numeric: true,
      render: (r) =>
        of(r).royalty === null ? (
          <span className={styles.none}>{t('fran.notSet')}</span>
        ) : (
          <span title={of(r).royaltyPlanName ?? t('royalty.custom')}>
            {t('fran.won', { v0: of(r).royalty!.toLocaleString('ko-KR') })}
          </span>
        ),
      exportValue: (r) => of(r).royalty ?? '',
    },
  ];
}

const CUSTOM = 'CUSTOM';

/** 계약 기간·상호이용료만 빨리 고치는 창 */
export function ContractModal({
  row,
  onClose,
  onSaved,
}: {
  row: ContractPart;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [plans, setPlans] = useState<RoyaltyPlan[]>([]);
  const [start, setStart] = useState(row.contractStart ?? '');
  const [end, setEnd] = useState(row.contractEnd ?? '');
  const [plan, setPlan] = useState(row.royaltyPlanId ?? CUSTOM);
  const [amount, setAmount] = useState(
    row.royaltyPlanId || row.royalty === null ? '' : row.royalty.toLocaleString(),
  );
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<RoyaltyPlan[]>('/franchise/royalty-plans')
      .then(setPlans)
      .catch(() => setPlans([]));
  }, []);
  const save = async () => {
    setBusy(true);
    try {
      const typed = amount.replace(/\D/g, '');
      // 보낸 칸만 바뀐다 — 가맹비·보증금 같은 다른 계약 정보는 그대로
      await api(`/franchise/branches/${row.orgUnitId}`, {
        method: 'PUT',
        body: JSON.stringify({
          contractStart: start || null,
          contractEnd: end || null,
          ...(plan === CUSTOM
            ? { royaltyPlanId: null, royalty: typed ? Number(typed) : null }
            : { royaltyPlanId: plan }),
        }),
      });
      toast({ type: 'success', title: t('fran.saved') });
      onClose();
      await onSaved();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('fran.saveFailed') });
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      size="sm"
      onOpenChange={(o) => !o && onClose()}
      title={t('fran.editContract')}
      description={row.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!!start && !!end && end < start}
            onClick={() => void save()}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <DatePicker label={t('fran.contractStart')} value={start} onChange={setStart} />
        <DatePicker
          label={t('fran.contractEnd')}
          value={end}
          min={start || undefined}
          onChange={setEnd}
        />
        <Select
          label={t('royalty.field')}
          value={plan}
          onValueChange={setPlan}
          options={[
            ...plans.map((p) => ({
              value: p.id,
              label: `${p.name} · ${t('fran.won', { v0: p.amount.toLocaleString('ko-KR') })}`,
            })),
            { value: CUSTOM, label: t('royalty.custom') },
          ]}
        />
        {plan === CUSTOM && (
          <Input
            label={t('fran.royaltyWon')}
            inputMode="numeric"
            value={amount}
            onChange={(e) => {
              const d = e.target.value.replace(/\D/g, '').slice(0, 10);
              setAmount(d ? Number(d).toLocaleString() : '');
            }}
          />
        )}
        <p>{t('fran.royaltyHint')}</p>
      </div>
    </Modal>
  );
}
