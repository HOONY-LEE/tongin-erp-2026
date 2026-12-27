import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, PhoneInput } from '../ui';
import { AddressField } from '../ui/AddressField';
import { api, ApiError } from '../../lib/api';
import { phoneDigits } from '../../lib/phone';
import styles from './account.module.css';

const FIELDS = [
  'phone',
  'email',
  'zipcode',
  'addr',
  'addrDetail',
  'birthDate',
  'emergencyName',
  'emergencyPhone',
  'emergencyRelation',
] as const;
type Form = Record<(typeof FIELDS)[number], string>;
const EMPTY = Object.fromEntries(FIELDS.map((k) => [k, ''])) as Form;

/** 19900131 → 1990-01-31 */
const birthText = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6)].filter(Boolean).join('-');
};
const birthOk = (v: string) => {
  if (!/^(19|20)\d{2}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === v && +d < Date.now();
};

/**
 * 계정을 처음 받은 직원이 보는 화면 — 자기 연락처 등을 확인·입력하고 시작한다.
 * 이미 들어 있는 값(옛 CS에서 옮긴 연락처 등)은 채워 둔다. 휴대폰만 꼭 넣고 나머지는 선택.
 */
export function ProfileSetup({
  employeeId,
  onDone,
  onLater,
  onLogout,
}: {
  employeeId: string;
  onDone: () => Promise<void>;
  onLater: () => void;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<Form>(EMPTY);
  const [name, setName] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<Partial<Record<keyof Form, string | null>> & { name: string }>(
      `/employees/${employeeId}/profile`,
    )
      .then((p) => {
        if (!alive) return;
        setName(p.name);
        setForm({
          ...(Object.fromEntries(FIELDS.map((k) => [k, p[k] ?? ''])) as Form),
          phone: phoneDigits(p.phone ?? ''),
          emergencyPhone: phoneDigits(p.emergencyPhone ?? ''),
          birthDate: p.birthDate?.slice(0, 10) ?? '',
        });
        setLoaded(true);
      })
      .catch(
        (e) => alive && setError(e instanceof ApiError ? e.message : t('account.setup.failed')),
      );
    return () => {
      alive = false;
    };
  }, [employeeId, t]);

  const set = (k: string, v: string) =>
    setForm((f) => ((FIELDS as readonly string[]).includes(k) ? { ...f, [k]: v } : f));
  const phoneOk = /^01\d{8,9}$/.test(form.phone);
  const emailOk = !form.email.trim() || /^\S+@\S+\.\S+$/.test(form.email.trim());
  const birthFine = !form.birthDate || birthOk(form.birthDate);
  const ready = loaded && phoneOk && emailOk && birthFine;
  const opt = (label: string) => `${label} (${t('account.setup.optional')})`;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/employees/${employeeId}/profile`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...Object.fromEntries(FIELDS.map((k) => [k, form[k].trim() || null])),
        }),
      });
      await onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('account.setup.failed'));
      setBusy(false);
    }
  };

  return (
    <div className={styles.forceWrap}>
      <form
        className={`${styles.forceCard} ${styles.setupCard}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) void save();
        }}
      >
        <h1>{t('account.setup.title')}</h1>
        <p>{t('account.setup.desc', { v0: name })}</p>
        <label className={styles.setupField}>
          <span>
            {t('account.setup.phone')} <i>*</i>
          </span>
          <PhoneInput
            value={form.phone}
            onChange={(v) => set('phone', v)}
            disabled={!loaded}
            aria-invalid={form.phone.length >= 10 && !phoneOk}
          />
          {form.phone.length >= 10 && !phoneOk && (
            <small className={styles.forceErr}>{t('account.setup.phoneBad')}</small>
          )}
        </label>
        <label className={styles.setupField}>
          <span>{opt(t('account.setup.email'))}</span>
          <Input
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            disabled={!loaded}
            aria-invalid={!emailOk}
          />
          {!emailOk && <small className={styles.forceErr}>{t('account.setup.emailBad')}</small>}
        </label>
        <AddressField
          addrPrefix=""
          label={opt(t('account.setup.address'))}
          values={form}
          setField={set}
        />
        <label className={styles.setupField}>
          <span>{opt(t('account.setup.birth'))}</span>
          <Input
            inputMode="numeric"
            autoComplete="bday"
            placeholder="1990-01-31"
            value={form.birthDate}
            onChange={(e) => set('birthDate', birthText(e.target.value))}
            disabled={!loaded}
            aria-invalid={!birthFine}
          />
          {!birthFine && <small className={styles.forceErr}>{t('account.setup.birthBad')}</small>}
        </label>
        <div className={styles.setupField}>
          <span>{opt(t('account.setup.emergency'))}</span>
          <div className={styles.setupRow}>
            <Input
              aria-label={`${t('account.setup.emergency')} ${t('account.setup.emName')}`}
              placeholder={t('account.setup.emName')}
              value={form.emergencyName}
              onChange={(e) => set('emergencyName', e.target.value)}
              disabled={!loaded}
              maxLength={50}
            />
            <Input
              aria-label={`${t('account.setup.emergency')} ${t('account.setup.emRelation')}`}
              placeholder={t('account.setup.emRelation')}
              value={form.emergencyRelation}
              onChange={(e) => set('emergencyRelation', e.target.value)}
              disabled={!loaded}
              maxLength={30}
            />
          </div>
          <PhoneInput
            aria-label={`${t('account.setup.emergency')} ${t('account.setup.phone')}`}
            autoComplete="off"
            value={form.emergencyPhone}
            onChange={(v) => set('emergencyPhone', v)}
            disabled={!loaded}
          />
        </div>
        <p>{t('account.setup.note')}</p>
        {/* 아래에 늘 보이는 단추 */}
        <div className={styles.setupFoot}>
          {error && (
            <span className={styles.forceErr} role="alert">
              {error}
            </span>
          )}
          <Button variant="primary" type="submit" disabled={!ready || busy}>
            {busy ? t('account.setup.saving') : t('account.setup.save')}
          </Button>
          <div className={styles.setupRow}>
            <Button variant="outline" type="button" onClick={onLater}>
              {t('account.setup.later')}
            </Button>
            <Button variant="outline" type="button" onClick={onLogout}>
              {t('account.force.logout')}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
