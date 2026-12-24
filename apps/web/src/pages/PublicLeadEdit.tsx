import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MapPin, X } from 'lucide-react';
import { Button, DatePicker, Input, Skeleton, Textarea } from '../components/ui';
import { SERVICE_UNAVAILABLE, toApiError } from '../lib/api';
import { embedPostcode, type PostcodeResult } from '../lib/daumPostcode';
import styles from './publicLeadEdit.module.css';

interface View {
  leadNo: string;
  customerName: string | null;
  moveDate: string | null;
  fromZipcode: string | null;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  toZipcode: string | null;
  toAddr: string | null;
  toAddrDetail: string | null;
  editable: boolean;
  editedAt: string | null;
  callCenter: string;
}
type Side = 'from' | 'to';
interface Picked {
  zipcode: string;
  addr: string;
  sido: string;
  sigungu: string;
  dong: string;
}

/** 공개 API — 로그인 토큰을 붙이지 않는다(고객 휴대폰에서 열리는 화면) */
async function call<T>(token: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/public/lead/${encodeURIComponent(token)}`, {
      ...init,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    throw new Error(SERVICE_UNAVAILABLE);
  }
  if (!res.ok) throw await toApiError(res, '/public/lead');
  return (await res.json().catch(() => ({}))) as T;
}

const kstToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

/** 우편번호 검색 — 화면 전체를 덮어 그 안에 띄운다(휴대폰) */
function PostcodeOverlay({
  onPick,
  onClose,
}: {
  onPick: (r: PostcodeResult) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const raf = requestAnimationFrame(() => {
      if (!cancelled) void embedPostcode(el, (r) => !cancelled && onPick(r)).catch(onClose);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div className={styles.overlay}>
      <div className={styles.overlayTop}>
        <b>{t('rlink.search')}</b>
        <button type="button" aria-label={t('rlink.close')} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <div ref={ref} className={styles.overlayBody} />
    </div>
  );
}

/**
 * 접수결과 링크(/r/:token) — 고객이 문자로 받은 링크에서 이사일·출발지·도착지를 확인하고 고친다.
 * 계약 전까지만 고칠 수 있다. 로그인 없이 연다.
 */
export default function PublicLeadEdit() {
  const { t } = useTranslation();
  const { token = '' } = useParams<{ token: string }>();
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [moveDate, setMoveDate] = useState('');
  const [picked, setPicked] = useState<Partial<Record<Side, Picked>>>({});
  const [detail, setDetail] = useState<Record<Side, string>>({ from: '', to: '' });
  const [note, setNote] = useState('');
  const [search, setSearch] = useState<Side | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (v: View) => {
    setView(v);
    setMoveDate(v.moveDate ?? '');
    setPicked({});
    setDetail({ from: v.fromAddrDetail ?? '', to: v.toAddrDetail ?? '' });
    setNote('');
  };

  useEffect(() => {
    call<View>(token)
      .then(apply)
      .catch((e) => setError((e as Error).message || t('rlink.openFailed')));
  }, [token]);

  const save = async () => {
    if (!view) return;
    const body: Record<string, string> = {};
    if (moveDate && moveDate !== (view.moveDate ?? '')) body.moveDate = moveDate;
    for (const s of ['from', 'to'] as const) {
      const p = picked[s];
      if (p) {
        body[`${s}Addr`] = p.addr;
        body[`${s}Zipcode`] = p.zipcode;
        body[`${s}Sido`] = p.sido;
        body[`${s}Sigungu`] = p.sigungu;
        if (s === 'from') body.fromDong = p.dong;
      }
      if (detail[s].trim() !== (view[`${s}AddrDetail`] ?? '')) body[`${s}AddrDetail`] = detail[s];
    }
    if (note.trim()) body.note = note.trim();
    if (!Object.keys(body).length) {
      setMsg({ ok: true, text: t('rlink.nothing') });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      apply(await call<View>(token, { method: 'POST', body: JSON.stringify(body) }));
      setMsg({ ok: true, text: t('rlink.saved') });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (error)
    return (
      <div className={styles.page}>
        <div className={styles.center}>{error}</div>
      </div>
    );
  if (!view)
    return (
      <div className={styles.page}>
        <main className={styles.main}>
          <Skeleton height={120} />
          <Skeleton height={240} />
        </main>
      </div>
    );

  const addrBlock = (s: Side) => {
    const p = picked[s];
    const addr = p?.addr ?? view[`${s}Addr`];
    const zip = p?.zipcode ?? view[`${s}Zipcode`];
    return (
      <section className={styles.field}>
        <span className={styles.label}>{t(`rlink.${s}`)}</span>
        <div className={styles.addr}>
          <MapPin size={16} />
          <span className={addr ? undefined : styles.muted}>
            {addr ? `${addr}${zip ? ` (${zip})` : ''}` : t('rlink.none')}
          </span>
          {view.editable && (
            <Button size="sm" variant="outline" onClick={() => setSearch(s)}>
              {addr ? t('rlink.change') : t('rlink.search')}
            </Button>
          )}
        </div>
        <Input
          value={detail[s]}
          disabled={!view.editable}
          placeholder={t('rlink.detail')}
          onChange={(e) => setDetail((d) => ({ ...d, [s]: e.target.value }))}
        />
      </section>
    );
  };

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <span className={styles.brand}>TONGIN</span>
        <span className={styles.no}>{t('rlink.leadNo', { v0: view.leadNo })}</span>
      </header>
      <main className={styles.main}>
        <div className={styles.hero}>
          <h1>{t('rlink.title')}</h1>
          <p>
            {view.customerName
              ? t('rlink.hello', { v0: view.customerName })
              : t('rlink.helloNoName')}{' '}
            {view.editable ? t('rlink.intro') : ''}
          </p>
        </div>
        {!view.editable && <div className={styles.locked}>{t('rlink.locked')}</div>}
        <div className={styles.card}>
          <section className={styles.field}>
            <span className={styles.label}>{t('rlink.moveDate')}</span>
            <DatePicker
              value={moveDate}
              min={kstToday()}
              disabled={!view.editable}
              onChange={(v) => setMoveDate(v)}
            />
          </section>
          {addrBlock('from')}
          {addrBlock('to')}
          {view.editable && (
            <section className={styles.field}>
              <span className={styles.label}>{t('rlink.note')}</span>
              <Textarea
                rows={3}
                value={note}
                placeholder={t('rlink.notePh')}
                onChange={(e) => setNote(e.target.value)}
              />
            </section>
          )}
          {msg && <div className={msg.ok ? styles.ok : styles.err}>{msg.text}</div>}
          {view.editable && (
            <Button variant="primary" loading={busy} onClick={() => void save()}>
              {t('rlink.save')}
            </Button>
          )}
          {view.editedAt && (
            <small className={styles.muted}>
              {t('rlink.editedAt', { v0: new Date(view.editedAt).toLocaleString() })}
            </small>
          )}
        </div>
        <p className={styles.call}>{t('rlink.call', { v0: view.callCenter })}</p>
      </main>
      {search && (
        <PostcodeOverlay
          onClose={() => setSearch(null)}
          onPick={(r) => {
            setPicked((p) => ({
              ...p,
              [search]: {
                zipcode: r.zonecode,
                addr: r.roadAddress || r.jibunAddress,
                sido: r.sido,
                sigungu: r.sigungu,
                dong: r.bname ?? '',
              },
            }));
            setDetail((d) => ({ ...d, [search]: '' }));
            setSearch(null);
          }}
        />
      )}
    </div>
  );
}
