import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Combobox, Textarea } from '@sunghoon_lee/akron-ui';
import { PhotoGrid } from '../photos/PhotoGrid';
import { api, ApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { Button, useToast } from '../ui';
import { EmployeeChip, type EmployeeBrief } from '../ui/EmployeeChip';
import { PhotoButton, PickedPhotos, usePhotoPicker } from './AsPhotos';
import styles from './AsProgress.module.css';

interface Log {
  id: string;
  kind: 'NOTE' | 'CREATED' | 'STATUS' | 'ASSIGNEE';
  body?: string | null;
  fromValue?: string | null;
  toValue?: string | null;
  createdAt: string;
  emp?: EmployeeBrief | null;
  photos?: { id: string }[];
}

/** 처리 기록 — 접수·처리 메모·상태·담당자 변경이 시간순으로 이어진다. 맨 아래에서 계속 적는다 */
export function AsProgress({
  ticketId,
  version,
  canWrite,
  statusLabel,
}: {
  ticketId: string;
  /** 바뀌면 다시 읽는다(상태·담당자를 바꾼 뒤) */
  version: number;
  canWrite: boolean;
  statusLabel: (code?: string | null) => string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const photos = usePhotoPicker();
  const { picked, preparing } = photos;

  useEffect(() => {
    let alive = true;
    api<Log[]>(`/support-tickets/${ticketId}/logs`)
      .then((r) => alive && setLogs(r))
      .catch((e: unknown) => {
        if (!alive) return;
        setLogs((cur) => cur ?? []);
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('asx.logFailed') });
      });
    return () => {
      alive = false;
    };
  }, [ticketId, version, toast, t]);

  const add = async () => {
    if ((!text.trim() && !picked.length) || busy || preparing) return;
    setBusy(true);
    try {
      setLogs(
        await api<Log[]>(`/support-tickets/${ticketId}/logs`, {
          method: 'POST',
          body: JSON.stringify({
            body: text.trim() || undefined,
            photos: await photos.toBase64(),
          }),
        }),
      );
      setText('');
      photos.clear();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : t('asx.saveFailed') });
    } finally {
      setBusy(false);
    }
  };

  const line = (l: Log) => {
    if (l.kind === 'CREATED') return t('asx.logCreated');
    if (l.kind === 'STATUS')
      return t('asx.logStatus', { v0: statusLabel(l.fromValue), v1: statusLabel(l.toValue) });
    return t('asx.logAssign', {
      v0: l.fromValue ?? t('asx.assigneeNone'),
      v1: l.toValue ?? t('asx.assigneeNone'),
    });
  };

  return (
    <section className="rd-card">
      <h3 className="rd-title">{t('asx.log')}</h3>
      {logs && !logs.length && <p className={styles.empty}>{t('asx.logEmpty')}</p>}
      <ol className={styles.list}>
        {(logs ?? []).map((l) => (
          <li key={l.id} className={l.kind === 'NOTE' ? styles.note : styles.event}>
            <div className={styles.head}>
              {l.emp ? <EmployeeChip emp={l.emp} /> : <span>{t('asx.unknownWho')}</span>}
              <time dateTime={l.createdAt}>{fmtDateTime(l.createdAt)}</time>
            </div>
            {(l.kind !== 'NOTE' || l.body) && (
              <p className={styles.body}>{l.kind === 'NOTE' ? l.body : line(l)}</p>
            )}
            {!!l.photos?.length && (
              <div className={styles.photos}>
                <PhotoGrid
                  base="/support-tickets/photos"
                  photos={l.photos.map((p) => ({
                    id: p.id,
                    uploadedBy: l.emp?.name ?? t('asx.unknownWho'),
                    createdAt: l.createdAt,
                  }))}
                />
              </div>
            )}
          </li>
        ))}
      </ol>
      {canWrite && (
        <div className={styles.write}>
          <Textarea
            value={text}
            rows={3}
            maxLength={2000}
            placeholder={t('asx.logPh')}
            aria-label={t('asx.log')}
            onChange={(e) => setText(e.target.value)}
          />
          <PickedPhotos picker={photos} disabled={busy} />
          <div className={styles.actions}>
            <PhotoButton picker={photos} disabled={busy} />
            <Button
              variant="primary"
              size="sm"
              disabled={busy || preparing || (!text.trim() && !picked.length)}
              onClick={() => void add()}
            >
              {t('asx.logAdd')}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

interface Person {
  id: string;
  name: string;
  orgUnit?: { name: string } | null;
  position?: { name: string } | null;
}

/** 담당자 고르기 — 고르면 바로 바뀌고 처리 기록에 남는다 */
export function AsAssignee({
  ticketId,
  assignee,
  onChanged,
}: {
  ticketId: string;
  assignee?: EmployeeBrief | null;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [people, setPeople] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    api<Person[]>(`/support-tickets/${ticketId}/assignees`)
      .then((r) => alive && setPeople(r))
      .catch(() => alive && setPeople([]));
    return () => {
      alive = false;
    };
  }, [ticketId]);

  const change = useCallback(
    async (id: string | null) => {
      if (id === (assignee?.id ?? null)) return;
      setBusy(true);
      try {
        await api(`/support-tickets/${ticketId}/assignee`, {
          method: 'POST',
          body: JSON.stringify({ assigneeEmpId: id }),
        });
        toast({ type: 'success', title: t('asx.assigned') });
        onChanged();
      } catch (e) {
        toast({ type: 'error', title: e instanceof ApiError ? e.message : t('asx.saveFailed') });
      } finally {
        setBusy(false);
      }
    },
    [assignee?.id, ticketId, onChanged, toast, t],
  );

  const options = people.map((p) => ({
    value: p.id,
    label: [p.name, p.position?.name, p.orgUnit?.name].filter(Boolean).join(' · '),
  }));
  // 지금 담당자가 고를 수 있는 목록에 없어도(퇴사 등) 이름은 보이게
  if (assignee && !people.some((p) => p.id === assignee.id))
    options.unshift({ value: assignee.id, label: assignee.name });
  return (
    <div className={styles.assignee}>
      <Combobox
        value={assignee?.id ?? null}
        onChange={(v) => void change(v ?? null)}
        options={options}
        placeholder={t('asx.assigneePh')}
        searchPlaceholder={t('ui.find')}
        emptyMessage={t('ui.noMatch')}
        disabled={busy}
        clearable
      />
    </div>
  );
}
