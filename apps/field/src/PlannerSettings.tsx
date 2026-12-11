import { useTranslation } from 'react-i18next';
import { ExternalLink, LogOut, Monitor, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { SUPPORTED_LANGS, setLang } from '@web/i18n';
import { FONT_SIZES, useTheme, type FontSize, type ThemeMode } from '@web/theme/ThemeProvider';
import s from './planner.module.css';

const FONT_KEY = { sm: 'fontSm', md: 'fontMd', lg: 'fontLg', xl: 'fontXl' } as const;
/** 글자 크기 단추 안의 '가' — 고르기 전에 크기 차이를 눈으로 본다 */
const FONT_SAMPLE: Record<FontSize, number> = { sm: 14, md: 17, lg: 20, xl: 23 };

/** 설정 — 화면 테마·글자 크기·언어·계정. 옛 앱의 설정 창과 같은 순서 */
export function PlannerSettings({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { mode, setMode, fontSize, setFontSize } = useTheme();
  const { user, logout, can } = useAuth();
  // CS works는 다른 주소의 별도 앱 — 주소(VITE_WORKS_URL)가 정해져 있을 때만 단추를 보인다
  const worksUrl = import.meta.env.VITE_WORKS_URL as string | undefined;
  const canErp = !!worksUrl && (can('STATS.READ') || can('LEAD.READ'));
  const themes: { v: ThemeMode; label: string; icon: JSX.Element }[] = [
    { v: 'system', label: t('plan.set.system'), icon: <Monitor size={20} /> },
    { v: 'light', label: t('plan.set.light'), icon: <Sun size={20} /> },
    { v: 'dark', label: t('plan.set.dark'), icon: <Moon size={20} /> },
  ];
  return (
    <div className={s.overlay} onClick={onClose}>
      <div
        className={s.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={t('plan.set.title')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={s.sheetHead}>
          <h2 className={s.sheetTitle}>{t('plan.set.title')}</h2>
          <button
            type="button"
            className={s.iconBtn}
            onClick={onClose}
            aria-label={t('plan.close')}
          >
            <X size={22} />
          </button>
        </div>

        <div className={s.field}>
          <span className={s.fieldLabel}>{t('plan.set.theme')}</span>
          <div className={s.choice}>
            {themes.map((th) => (
              <button
                key={th.v}
                type="button"
                className={s.choiceItem}
                aria-pressed={mode === th.v}
                onClick={() => setMode(th.v)}
              >
                {th.icon}
                {th.label}
              </button>
            ))}
          </div>
        </div>

        <div className={s.field}>
          <span className={s.fieldLabel}>{t('plan.set.font')}</span>
          <div className={s.choice}>
            {FONT_SIZES.map((f) => (
              <button
                key={f}
                type="button"
                className={s.choiceItem}
                aria-pressed={fontSize === f}
                onClick={() => setFontSize(f)}
              >
                <span style={{ fontSize: FONT_SAMPLE[f], lineHeight: 1, fontWeight: 800 }}>가</span>
                {t(`plan.set.${FONT_KEY[f]}`)}
              </button>
            ))}
          </div>
          <div className={s.preview}>{t('plan.set.preview')}</div>
        </div>

        <div className={s.field}>
          <span className={s.fieldLabel}>{t('plan.set.lang')}</span>
          <div className={s.choice}>
            {SUPPORTED_LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                className={s.choiceItem}
                style={{ minHeight: 48 }}
                aria-pressed={i18n.language === l.code}
                onClick={() => setLang(l.code)}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <div className={s.field}>
          <span className={s.fieldLabel}>
            {t('plan.set.account')} · {user?.employeeName ?? user?.loginId}
          </span>
          {canErp && (
            <button
              type="button"
              className={s.btn}
              onClick={() => window.open(worksUrl, '_blank', 'noopener')}
            >
              <ExternalLink size={18} />
              {t('plan.set.toErp')}
            </button>
          )}
          <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={logout}>
            <LogOut size={18} />
            {t('plan.set.logout')}
          </button>
        </div>
      </div>
    </div>
  );
}
