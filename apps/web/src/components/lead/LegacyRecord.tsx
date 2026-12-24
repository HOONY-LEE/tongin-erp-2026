import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { api } from '../../lib/api';
import styles from './LegacyRecord.module.css';

interface OldItem {
  name: string;
  stat?: string;
  /** 그 품목만 취소됨 */
  off?: boolean;
  qty?: number;
  amt?: number;
  staff?: string;
  advice?: string;
  memo?: string;
  workMemo?: string;
}
interface OldPlace {
  pyeong?: number;
  note?: string;
}
interface OldContract {
  staff?: string;
  depositDay?: string;
  balanceDay?: string;
  notes?: string[];
  lines?: { name: string; qty: number; price: number; amount: number }[];
}
interface OldRecord {
  recNum?: string;
  beNm?: string;
  pathName?: string;
  memo?: string;
  cbm?: number;
  contracts?: Record<string, OldContract>;
  detail?: {
    from?: OldPlace;
    to?: OldPlace;
    truck?: Record<string, number>;
    work?: string;
    packDay?: string;
    keepFrom?: string;
    keepTo?: string;
    wantMove?: number;
    wantOption?: number;
    wish?: string[];
    items?: OldItem[];
    goods?: { name?: string; qty?: number; cbm?: number; amt?: number }[];
    notes?: { kind: string; day?: string; text: string }[];
  } | null;
}

/**
 * 옛 CS 기록 — 옛 CS에서 옮긴 접수의 금액·메모·품목(사다리차 등)·계약 내용을 그대로 보여 준다.
 * 새 시스템에서 받은 접수면 아무것도 그리지 않는다.
 */
export function LegacyRecord({ leadId }: { leadId: string }) {
  const { t } = useTranslation();
  const [rec, setRec] = useState<{ total: number | null; legacy: OldRecord | null } | null>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    let alive = true;
    setRec(null);
    api<{ total: number | null; legacy: OldRecord | null }>(`/leads/${leadId}/legacy`)
      .then((r) => alive && setRec(r))
      .catch(() => undefined); // 곁들이는 카드라 못 읽어도 화면은 그대로
    return () => {
      alive = false;
    };
  }, [leadId]);

  const old = rec?.legacy;
  if (!rec || !old) return null;
  const d = old.detail ?? {};
  const won = (v?: number | null) => (v ? t('oldcs.won', { v: v.toLocaleString() }) : '-');
  const items = d.items ?? [];
  const facts: [string, string | undefined][] = [
    [t('oldcs.no'), old.recNum],
    [t('oldcs.status'), items[0]?.stat],
    [t('oldcs.branch'), old.beNm],
    [t('oldcs.path'), old.pathName],
    [t('oldcs.staff'), items[0]?.staff],
    [
      t('oldcs.pyeong'),
      d.from?.pyeong || d.to?.pyeong
        ? t('oldcs.pyeongV', { from: d.from?.pyeong ?? '-', to: d.to?.pyeong ?? '-' })
        : undefined,
    ],
    [t('oldcs.place'), [d.from?.note, d.to?.note].filter(Boolean).join(' → ') || undefined],
    [t('oldcs.volume'), old.cbm ? `${old.cbm} CBM` : undefined],
    [
      t('oldcs.truck'),
      Object.entries(d.truck ?? {})
        .map(([ton, n]) => t('oldcs.truckV', { ton, n }))
        .join(', ') || undefined,
    ],
    [t('oldcs.pack'), d.packDay],
    [
      t('oldcs.keep'),
      d.keepFrom || d.keepTo ? `${d.keepFrom ?? ''} ~ ${d.keepTo ?? ''}` : undefined,
    ],
    [
      t('oldcs.want'),
      d.wantMove || d.wantOption
        ? t('oldcs.wantV', { move: won(d.wantMove), option: won(d.wantOption) })
        : undefined,
    ],
    [t('oldcs.wish'), d.wish?.join(', ')],
    [t('oldcs.work'), d.work],
  ];
  const memos = [
    ...(old.memo ? [[t('oldcs.memo'), old.memo] as [string, string]] : []),
    ...items.flatMap((x) =>
      (
        [
          [t('oldcs.advice'), x.advice],
          [`${t('oldcs.memo')} · ${x.name}`, x.memo],
          [`${t('oldcs.work')} · ${x.name}`, x.workMemo],
        ] as [string, string | undefined][]
      ).filter((m): m is [string, string] => !!m[1]),
    ),
    // 품목마다 같은 글이 되풀이되면 한 번만
  ].filter((m, i, all) => all.findIndex((x) => x[1] === m[1]) === i) as [string, string][];
  // 계약 품목이 접수 품목과 똑같으면 두 번 보여 주지 않는다
  const key = (rows: { name: string; amt?: number }[]) =>
    rows
      .map((x) => `${x.name}|${x.amt ?? 0}`)
      .sort()
      .join('\n');
  const itemKey = key(items.filter((x) => !x.off));
  const sameAsItems = (c: OldContract) =>
    key((c.lines ?? []).map((l) => ({ name: l.name, amt: l.amount }))) === itemKey;

  return (
    <section className={styles.card}>
      <button
        type="button"
        className={styles.head}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <b>{t('oldcs.title')}</b>
        {!!rec.total && (
          <span className={styles.total}>
            {t('oldcs.total')} <strong>{won(rec.total)}</strong>
          </span>
        )}
        <span className={styles.toggle}>
          {open ? t('oldcs.less') : t('oldcs.more')}
          <ChevronDown size={16} className={open ? styles.up : undefined} />
        </span>
      </button>
      {open && (
        <div className={styles.body}>
          <p className={styles.hint}>{t('oldcs.hint')}</p>
          <dl className={styles.facts}>
            {facts
              .filter((f) => f[1])
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>
          {memos.map(([k, v], i) => (
            <div key={i} className={styles.memo}>
              <span>{k}</span>
              <p>{v}</p>
            </div>
          ))}
          {items.length > 0 && (
            <Table title={t('oldcs.items')}>
              {items.map((x, i) => (
                <tr key={i} className={x.off ? styles.off : undefined}>
                  <td>
                    {x.name}
                    {x.off && <em>{t('oldcs.off')}</em>}
                  </td>
                  <td className={styles.num}>{x.qty ?? '-'}</td>
                  <td className={styles.num}>{won(x.amt)}</td>
                </tr>
              ))}
            </Table>
          )}
          {Object.entries(old.contracts ?? {}).map(([no, c]) => (
            <div key={no}>
              {!c.lines?.length || sameAsItems(c) ? (
                <div className={styles.sub}>{`${t('oldcs.contract')} · ${no}`}</div>
              ) : (
                <Table title={`${t('oldcs.contract')} · ${no}`}>
                  {c.lines.map((l, i) => (
                    <tr key={i}>
                      <td>{l.name}</td>
                      <td className={styles.num}>{l.qty}</td>
                      <td className={styles.num}>{won(l.amount)}</td>
                    </tr>
                  ))}
                </Table>
              )}
              {(c.depositDay || c.balanceDay) && (
                <p className={styles.hint}>
                  {t('oldcs.payDays', { dep: c.depositDay ?? '-', bal: c.balanceDay ?? '-' })}
                </p>
              )}
              {(c.notes ?? []).map((n, i) => (
                <div key={i} className={styles.memo}>
                  <p>{n}</p>
                </div>
              ))}
            </div>
          ))}
          {!!d.goods?.length && (
            <Table title={`${t('oldcs.goods')} ${d.goods.length}`}>
              {d.goods.map((g, i) => (
                <tr key={i}>
                  <td>
                    {g.name ?? '-'}
                    {!!g.cbm && <small>{g.cbm} CBM</small>}
                  </td>
                  <td className={styles.num}>{g.qty ?? '-'}</td>
                  <td className={styles.num}>{won(g.amt)}</td>
                </tr>
              ))}
            </Table>
          )}
          {!!d.notes?.length && <div className={styles.sub}>{t('oldcs.notes')}</div>}
          {d.notes?.map((n, i) => (
            <div key={i} className={styles.memo}>
              <span>{[n.kind, n.day].filter(Boolean).join(' · ')}</span>
              <p>{n.text}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Table({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div>
      <div className={styles.sub}>{title}</div>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{t('oldcs.item')}</th>
            <th className={styles.num}>{t('oldcs.qty')}</th>
            <th className={styles.num}>{t('oldcs.amount')}</th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
