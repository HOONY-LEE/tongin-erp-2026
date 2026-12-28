import { Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { passwordStrength, RULES, STRENGTH } from './passwordRules';
import styles from './account.module.css';

/**
 * 비밀번호 안전도 — 새 비밀번호 칸 바로 아래에 둔다(만들기·바꾸기·재설정 공용).
 * 막대: 위험(빨강) 1칸 · 보통(주황) 2칸 · 안전(초록) 3칸, 아래에 규칙별 맞음·안 맞음.
 */
export function PasswordMeter({
  value,
  current,
}: {
  value: string;
  /** 지금 비밀번호 — 새 비밀번호가 이것과 같으면 알려 준다 */
  current?: string;
}) {
  const { t } = useTranslation();
  const strength = passwordStrength(value);
  const s = STRENGTH[strength];
  return (
    <div className={styles.meterBox}>
      <div className={styles.meter} aria-live="polite">
        <div className={styles.bars}>
          {[1, 2, 3].map((i) => (
            <span key={i} style={{ background: s && strength >= i ? s.color : undefined }} />
          ))}
        </div>
        {s && <b style={{ color: s.color }}>{t(`account.pw.strength.${s.key}`)}</b>}
      </div>
      <ul className={styles.rules}>
        {RULES.map((r) => {
          const ok = r.ok(value);
          return (
            <li key={r.key} className={ok ? styles.ruleOk : undefined}>
              {ok ? <Check size={13} /> : <X size={13} />}
              {t(`account.pw.rule.${r.key}`)}
            </li>
          );
        })}
        {value && value === current && (
          <li className={styles.ruleNo}>
            <X size={13} />
            {t('account.pw.mustDiffer')}
          </li>
        )}
      </ul>
    </div>
  );
}
