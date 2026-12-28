import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, Monitor, Moon, Sun, UserRound, X } from 'lucide-react';
import { VOLUME_UNITS } from '@tongin/shared';
import { useAuth } from '@web/auth/AuthContext';
import { api, ApiError } from '@web/lib/api';
import { ProfileEditModal, type MyProfile } from '@web/components/account/ProfileEditModal';
import { PasswordChangeModal } from '@web/components/account/PasswordChangeModal';
import { SUPPORTED_LANGS, setLang } from '@web/i18n';
import { FONT_SIZES, useTheme, type FontSize, type ThemeMode } from '@web/theme/ThemeProvider';
import { setUnitPref, useUnitPref } from './unitPref';
import { useToast } from './ui';
import { PushSetting } from './PushAsk';
import s from './planner.module.css';

const FONT_KEY = { sm: 'fontSm', md: 'fontMd', lg: 'fontLg', xl: 'fontXl' } as const;
/** 글자 크기 단추 안의 '가' — 고르기 전에 크기 차이를 눈으로 본다 */
const FONT_SAMPLE: Record<FontSize, number> = { sm: 14, md: 17, lg: 20, xl: 23 };

/** 설정 — 화면 테마·글자 크기·견적 단위·언어·내 프로필·비밀번호. 로그아웃·CS works 열기는 프로필 메뉴(ProfileMenu) */
export function AppSettings({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { mode, setMode, fontSize, setFontSize } = useTheme();
  const { can, user } = useAuth();
  const toast = useToast();
  const unit = useUnitPref();
  const [pw, setPw] = useState(false);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const openProfile = async () => {
    try {
      setProfile(await api<MyProfile>(`/employees/${user?.employeeId}/profile`));
      setEditing(true);
    } catch (e) {
      toast({
        type: 'error',
        title: e instanceof ApiError ? e.message : t('profile.loadFailed'),
      });
    }
  };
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

        {can('ESTIMATE.UPDATE') && (
          <div className={s.field}>
            <span className={s.fieldLabel}>{t('plan.set.unit')}</span>
            <div className={s.choice}>
              {VOLUME_UNITS.map((u) => (
                <button
                  key={u}
                  type="button"
                  className={s.choiceItem}
                  style={{ minHeight: 48 }}
                  aria-pressed={unit === u}
                  onClick={() => setUnitPref(u)}
                >
                  {t(`est.unit.${u}`)}
                </button>
              ))}
            </div>
            <div className={s.muted}>{t('plan.set.unitHint')}</div>
          </div>
        )}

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

        <PushSetting />

        {user?.employeeId && (
          <div className={s.field}>
            <span className={s.fieldLabel}>{t('profile.mine')}</span>
            <button
              type="button"
              className={`${s.btn} ${s.btnBlock}`}
              onClick={() => void openProfile()}
            >
              <UserRound size={18} />
              {t('profile.editTitle')}
            </button>
          </div>
        )}

        <div className={s.field}>
          <span className={s.fieldLabel}>{t('plan.set.password')}</span>
          <button type="button" className={`${s.btn} ${s.btnBlock}`} onClick={() => setPw(true)}>
            <KeyRound size={18} />
            {t('account.pw.title')}
          </button>
        </div>
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <PasswordChangeModal open={pw} onClose={() => setPw(false)} />
        {profile && (
          <ProfileEditModal
            profile={profile}
            open={editing}
            onOpenChange={setEditing}
            onSaved={setProfile}
          />
        )}
      </div>
    </div>
  );
}
