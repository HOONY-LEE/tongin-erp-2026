import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Combobox, Textarea } from '@sunghoon_lee/akron-ui';
import { ImagePlus, X } from 'lucide-react';
import { PhotoGrid } from '../photos/PhotoGrid';
import { blobToBase64, preparePhoto } from '../photos/workPhotos';
import { api, ApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { Button, useToast } from '../ui';
import { EmployeeChip, type EmployeeBrief } from '../ui/EmployeeChip';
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

/** 붙이기로 고른 사진 — 줄인 뒤 화면에 먼저 보여 준다 */
interface Picked {
  url: string;
  blob: Blob;
}
const MAX_PHOTOS = 10;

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
  const [picked, setPicked] = useState<Picked[]>([]);
  const [preparing, setPreparing] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  // 화면을 떠날 때 미리 보기 주소를 정리한다
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  useEffect(() => () => pickedRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const pick = async (files: File[]) => {
    const room = MAX_PHOTOS - picked.length;
    if (files.length > room)
      toast({ type: 'warning', title: t('asx.photoMax', { v0: MAX_PHOTOS }) });
    setPreparing(true);
    try {
      // 큰 사진이 한꺼번에 메모리에 오르지 않게 한 장씩 줄인다
      for (const f of files.slice(0, room)) {
        try {
          const { blob } = await preparePhoto(f);
          setPicked((cur) => [...cur, { url: URL.createObjectURL(blob), blob }]);
        } catch (e) {
          toast({ type: 'error', title: e instanceof Error ? e.message : t('asx.saveFailed') });
        }
      }
    } finally {
      setPreparing(false);
    }
  };

  const unpick = (p: Picked) => {
    URL.revokeObjectURL(p.url);
    setPicked((cur) => cur.filter((x) => x !== p));
  };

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
            photos: await Promise.all(picked.map((p) => blobToBase64(p.blob))),
          }),
        }),
      );
      setText('');
      picked.forEach((p) => URL.revokeObjectURL(p.url));
      setPicked([]);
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
          {!!picked.length && (
            <div className={styles.picked}>
              {picked.map((p) => (
                <span key={p.url} className={styles.pick}>
                  <img src={p.url} alt={t('asx.photo')} />
                  <button
                    type="button"
                    aria-label={t('asx.photoRemove')}
                    disabled={busy}
                    onClick={() => unpick(p)}
                  >
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <input
            ref={file}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              if (files.length) void pick(files);
            }}
          />
          <div className={styles.actions}>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || preparing || picked.length >= MAX_PHOTOS}
              onClick={() => file.current?.click()}
            >
              <ImagePlus size={16} />
              {t('asx.photoAdd')}
            </Button>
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
