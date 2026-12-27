import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, Lock } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { Button, Textarea, useToast } from '../ui';
import styles from './estimate.module.css';

/**
 * 견적 메모 — 고객 계약서 1쪽 왼쪽 칸에 나온다(기업이전 문서에는 그 칸이 없어 직원만 본다).
 * 통인 WORKS의 기본정보 탭 맨 아래에 있다.
 */
export function EstimateMemo({
  estimateId,
  memo,
  canEdit,
  onContract,
  onSaved,
}: {
  estimateId: string;
  memo: string | null;
  canEdit: boolean;
  /** 고객 계약서에 나오는 견적인가(기업이전이 아니면) */
  onContract: boolean;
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
          {onContract ? <FileText size={12} aria-hidden /> : <Lock size={12} aria-hidden />}{' '}
          {t(onContract ? 'est.memoOnContract' : 'est.memoStaffOnly')}
        </span>
      </div>
      <Textarea
        rows={3}
        maxLength={4000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t(onContract ? 'est.memoContractPh' : 'est.memoPh')}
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
