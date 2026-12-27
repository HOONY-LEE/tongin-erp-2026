import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { Button, Textarea, useToast } from '../ui';
import styles from './estimate.module.css';

/**
 * 견적 메모 — 직원만 본다(고객 견적서·계약서에 나오지 않는다). 통인 WORKS의 기본정보 탭 맨 아래에 있다.
 * 고객에게 보여 줄 작업 지시는 기본정보의 '작업 지시사항'에 적는다.
 */
export function EstimateMemo({
  estimateId,
  memo,
  canEdit,
  onSaved,
}: {
  estimateId: string;
  memo: string | null;
  canEdit: boolean;
  onSaved: (memo: string | null) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [text, setText] = useState(memo ?? '');
  const [saving, setSaving] = useState(false);
  useEffect(() => setText(memo ?? ''), [estimateId, memo]);
  const dirty = text.trim() !== (memo ?? '');

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await api<{ memo: string | null }>(`/estimates/${estimateId}/memo`, {
        method: 'PUT',
        body: JSON.stringify({ memo: text }),
      });
      onSaved(r.memo);
      toast({ type: 'success', title: t('est.memoSaved') });
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('est.saveFailed') });
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit && !memo) return null;
  return (
    <section className={styles.memoBox} aria-label={t('est.memoTitle')}>
      <div className={styles.memoHead}>
        <b>{t('est.memoTitle')}</b>
        <span className={styles.memoOnly}>
          <Lock size={12} aria-hidden /> {t('est.memoStaffOnly')}
        </span>
      </div>
      <Textarea
        rows={3}
        maxLength={4000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t('est.memoPh')}
        aria-label={t('est.memoTitle')}
        disabled={!canEdit}
      />
      {dirty && canEdit && (
        <div className={styles.memoFoot}>
          <Button variant="outline" size="sm" disabled={saving} onClick={() => setText(memo ?? '')}>
            {t('est.memoReset')}
          </Button>
          <Button variant="primary" size="sm" loading={saving} onClick={() => void save()}>
            {t('est.memoSave')}
          </Button>
        </div>
      )}
    </section>
  );
}
