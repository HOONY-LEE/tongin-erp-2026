import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, Input, Switch, Textarea, useToast } from '@sunghoon_lee/akron-ui';
import {
  CS_SETTING_DEFAULT,
  csIsStaffTime,
  type CsAnswerMode,
  type CsSettingData,
  type CsStaffWindow,
} from '@tongin/shared';
import { PageCard, PageHeader, PageSkeleton, SegmentedControl, TimePicker } from '../components/ui';
import { api, ApiError } from '../lib/api';
import styles from './csSettings.module.css';

interface AiAgent {
  available: boolean;
  name: string | null;
  instructions: string;
  greeting: boolean;
  idlePrompt: string;
  maxDurationSeconds: number | null;
}
interface Loaded {
  setting: CsSettingData;
  ai: AiAgent;
  updatedAt: string | null;
  updatedByName: string | null;
}

type DayKey = 'weekday' | 'saturday' | 'sunday';
const DAYS: DayKey[] = ['weekday', 'saturday', 'sunday'];
const DEFAULT_WINDOW: CsStaffWindow = { from: '09:00', to: '18:00' };

/**
 * 상담 설정 — 대표번호 전화를 언제 사람이 받고 언제 AI 상담원이 받을지, AI 전화 문구, 안내 멘트.
 * 상담 설정 그룹(CS_CALL.SETTING)·슈퍼관리자만. 상담 콘솔 머리글의 [상담 설정]으로 들어온다.
 */
export default function CsSettings() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [s, setS] = useState<CsSettingData>(CS_SETTING_DEFAULT);
  const [ai, setAi] = useState<AiAgent | null>(null);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const apply = (d: Loaded) => {
    setLoaded(d);
    setS(d.setting);
    setAi(d.ai);
  };
  useEffect(() => {
    api<Loaded>('/cs-settings')
      .then(apply)
      .catch((e) =>
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('csset.loadFailed') }),
      );
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const dirty = useMemo(() => {
    if (!loaded) return false;
    return (
      JSON.stringify(s) !== JSON.stringify(loaded.setting) ||
      JSON.stringify(ai) !== JSON.stringify(loaded.ai)
    );
  }, [s, ai, loaded]);

  if (!loaded || !ai) return <PageSkeleton />;

  const staffNow = csIsStaffTime(s, now);
  const setDay = (k: DayKey, w: CsStaffWindow | null) => setS((x) => ({ ...x, [k]: w }));

  const save = async () => {
    setSaving(true);
    try {
      const d = await api<Loaded>('/cs-settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...s,
          ...(ai.available && {
            ai: { instructions: ai.instructions, greeting: ai.greeting, idlePrompt: ai.idlePrompt },
          }),
        }),
      });
      apply(d);
      toast({ type: 'success', title: t('csset.saved') });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('csset.saveFailed') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title={t('csset.title')}
        subtitle={t('csset.subtitle')}
        breadcrumbs={[{ label: t('nav.callcenter'), onClick: () => navigate('/callcenter') }]}
        actions={
          <>
            {loaded.updatedAt && (
              <span className={styles.updated}>
                {t('csset.lastSaved', {
                  v0: loaded.updatedByName ?? '-',
                  v1: new Date(loaded.updatedAt).toLocaleString(),
                })}
              </span>
            )}
            <Button variant="primary" size="sm" disabled={!dirty} loading={saving} onClick={save}>
              {t('common.save')}
            </Button>
          </>
        }
      />

      <PageCard title={t('csset.modeTitle')}>
        <div className={styles.row}>
          <SegmentedControl
            value={s.mode}
            onChange={(v) => setS((x) => ({ ...x, mode: v as CsAnswerMode }))}
            options={(['AUTO', 'STAFF', 'AI'] as const).map((m) => ({
              value: m,
              label: t(`csset.mode.${m}`),
            }))}
          />
          <span className={staffNow ? styles.nowStaff : styles.nowAi}>
            {staffNow ? t('csset.nowStaff') : t('csset.nowAi')}
          </span>
        </div>
        <p className={styles.hint}>{t(`csset.modeHint.${s.mode}`)}</p>
        {!ai.available && s.mode !== 'STAFF' && <p className={styles.warn}>{t('csset.noAgent')}</p>}
      </PageCard>

      {s.mode === 'AUTO' && (
        <PageCard title={t('csset.hoursTitle')}>
          <p className={styles.hint}>{t('csset.hoursHint')}</p>
          <div className={styles.days}>
            {DAYS.map((k) => {
              const w = s[k];
              return (
                <div key={k} className={styles.day}>
                  <b className={styles.dayName}>{t(`csset.day.${k}`)}</b>
                  <Switch
                    size="sm"
                    checked={!!w}
                    onCheckedChange={(on: boolean) => setDay(k, on ? DEFAULT_WINDOW : null)}
                    label={t('csset.staffOn')}
                  />
                  {w ? (
                    <span className={styles.window}>
                      <div className={styles.time}>
                        <TimePicker
                          size="sm"
                          minuteStep={10}
                          value={w.from}
                          onChange={(v) => v && setDay(k, { ...w, from: v })}
                          aria-label={t('csset.from')}
                        />
                      </div>
                      <span>~</span>
                      <div className={styles.time}>
                        <TimePicker
                          size="sm"
                          minuteStep={10}
                          value={w.to}
                          onChange={(v) => v && setDay(k, { ...w, to: v })}
                          aria-label={t('csset.to')}
                        />
                      </div>
                      <span className={styles.muted}>{t('csset.restAi')}</span>
                    </span>
                  ) : (
                    <span className={styles.muted}>{t('csset.allDayAi')}</span>
                  )}
                </div>
              );
            })}
          </div>
        </PageCard>
      )}

      <PageCard title={t('csset.aiTitle')}>
        {ai.available ? (
          <div className={styles.stack}>
            <p className={styles.hint}>{t('csset.aiHint')}</p>
            <Switch
              size="sm"
              checked={ai.greeting}
              onCheckedChange={(v: boolean) => setAi({ ...ai, greeting: v })}
              label={t('csset.aiGreeting')}
            />
            <label className={styles.field}>
              <span>{t('csset.aiInstructions')}</span>
              <Textarea
                rows={16}
                maxLength={16000}
                value={ai.instructions}
                onChange={(e) => setAi({ ...ai, instructions: e.target.value })}
              />
              <small className={styles.muted}>
                {t('csset.chars', { v0: ai.instructions.length.toLocaleString(), v1: '16,000' })}
              </small>
            </label>
            <label className={styles.field}>
              <span>{t('csset.aiIdle')}</span>
              <Input
                maxLength={100}
                value={ai.idlePrompt}
                placeholder={t('csset.aiIdlePh')}
                onChange={(e) => setAi({ ...ai, idlePrompt: e.target.value })}
              />
            </label>
          </div>
        ) : (
          <p className={styles.warn}>{t('csset.noAgent')}</p>
        )}
      </PageCard>

      <PageCard title={t('csset.msgTitle')}>
        <div className={styles.stack}>
          <p className={styles.hint}>{t('csset.msgHint')}</p>
          <label className={styles.field}>
            <span>{t('csset.msgCallback')}</span>
            <Textarea
              rows={2}
              maxLength={300}
              value={s.msgCallback}
              onChange={(e) => setS((x) => ({ ...x, msgCallback: e.target.value }))}
            />
          </label>
          <label className={styles.field}>
            <span>{t('csset.msgBusy')}</span>
            <Textarea
              rows={2}
              maxLength={300}
              value={s.msgBusy}
              onChange={(e) => setS((x) => ({ ...x, msgBusy: e.target.value }))}
            />
          </label>
        </div>
      </PageCard>
    </div>
  );
}
