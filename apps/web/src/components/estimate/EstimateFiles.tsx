import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Camera, FileText, FolderOpen, Trash2 } from 'lucide-react';
import { tDyn } from '../../i18n';
import { api, ApiError, getToken, toApiError } from '../../lib/api';
import { fmtDateTime } from '../../lib/dateFormat';
import { blobToBase64, preparePhoto } from '../photos/workPhotos';
import { Button, ConfirmModal, useToast } from '../ui';
import styles from './EstimateFiles.module.css';

/** apps/api/src/modules/planner/planner.service.ts EstimateFileMeta */
interface FileMeta {
  id: string;
  kind: string;
  fileName: string;
  mediaType: string;
  size: number;
  uploadedBy: string;
  mine: boolean;
  createdAt: string;
}
const KINDS = ['SHEET', 'PHOTO', 'ETC'] as const;
const MAX_BYTES = 10 * 1024 * 1024;

/** <img>는 Authorization 헤더를 못 보내므로 인증 fetch → blob URL */
const blobCache = new Map<string, Promise<string>>();
function fileUrl(id: string): Promise<string> {
  let p = blobCache.get(id);
  if (!p) {
    p = (async () => {
      const token = getToken();
      const res = await fetch(`/api/estimate-files/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw await toApiError(res, `/estimate-files/${id}`);
      return URL.createObjectURL(await res.blob());
    })();
    p.catch(() => blobCache.delete(id));
    blobCache.set(id, p);
  }
  return p;
}

function Thumb({ file, onOpen }: { file: FileMeta; onOpen: () => void }) {
  const { t } = useTranslation();
  const isImage = file.mediaType.startsWith('image/');
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!isImage) return;
    let alive = true;
    fileUrl(file.id).then(
      (u) => alive && setUrl(u),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [file.id, isImage]);
  return (
    <button
      type="button"
      className={styles.fileThumb}
      onClick={onOpen}
      aria-label={`${t('plan.files.open')} — ${file.fileName}`}
    >
      {isImage && url ? <img src={url} alt={file.fileName} /> : <FileText size={34} />}
    </button>
  );
}

/**
 * 견적 첨부 — 플래너가 현장에서 올린 견적서(사진·PDF)와 현장 사진.
 * paper면 손으로 쓴 종이 계약서만 — 전자계약서를 쓰기 어려운 고객용.
 * 플래너 앱과 CS works 견적 화면(4단계)이 같은 목록을 본다.
 */
export function EstimateFiles({
  estimateId,
  canEdit,
  paper,
  onChange,
}: {
  estimateId: string;
  canEdit: boolean;
  /** 종이 계약서 사진만 다룬다 */
  paper?: boolean;
  /** 올리거나 지운 뒤 */
  onChange?: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [files, setFiles] = useState<FileMeta[] | null>(null);
  const [kind, setKind] = useState<(typeof KINDS)[number]>('SHEET');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<FileMeta | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const all = await api<FileMeta[]>(`/estimates/${estimateId}/files`);
      setFiles(paper ? all.filter((f) => f.kind === 'PAPER') : all);
    } catch {
      setFiles([]);
    }
  }, [estimateId, paper]);
  useEffect(() => {
    void load();
  }, [load]);

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    let ok = 0;
    try {
      for (const f of Array.from(list)) {
        const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
        // 사진은 긴 변 1600px JPEG로 줄여 올린다(현장 모바일 데이터 절약)
        const blob: Blob = isPdf ? f : (await preparePhoto(f)).blob;
        if (blob.size > MAX_BYTES) throw new Error(t('plan.files.tooBig'));
        const fileName = isPdf ? f.name : f.name.replace(/\.[^.]+$/, '') + '.jpg';
        await api(`/estimates/${estimateId}/files`, {
          method: 'POST',
          body: JSON.stringify({
            kind: paper ? 'PAPER' : kind,
            fileName,
            data: await blobToBase64(blob),
          }),
        });
        ok++;
      }
      toast({ type: 'success', title: t('plan.files.uploaded') });
    } catch (e) {
      toast({
        type: 'error',
        title: e instanceof Error && e.message ? e.message : t('plan.files.uploadFailed'),
      });
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = '';
      if (pickRef.current) pickRef.current.value = '';
      if (ok) {
        void load();
        onChange?.();
      }
    }
  };

  const open = (f: FileMeta) =>
    fileUrl(f.id).then(
      // 사진은 화면 위에 크게, PDF는 새 창
      (u) =>
        f.mediaType.startsWith('image/') ? setViewing(u) : window.open(u, '_blank', 'noopener'),
      (e) => toast({ type: 'error', title: e instanceof ApiError ? e.message : String(e) }),
    );

  const remove = async () => {
    if (!removing) return;
    try {
      await api(`/estimates/${estimateId}/files/${removing.id}`, { method: 'DELETE' });
      blobCache.delete(removing.id);
      toast({ type: 'success', title: t('plan.files.removed') });
      setRemoving(null);
      void load();
      onChange?.();
    } catch (e) {
      toast({ type: 'error', title: e instanceof ApiError ? e.message : String(e) });
    }
  };

  // 올릴 수 없고 올라온 것도 없으면(CS works에서 대부분의 견적) 자리를 차지하지 않는다
  if (!canEdit && !files?.length) return null;

  return (
    <div className={styles.box}>
      <div>
        <div className={styles.title}>{t(paper ? 'plan.ct.paperTitle' : 'plan.files.title')}</div>
        {canEdit && (
          <div className={styles.desc}>{t(paper ? 'plan.ct.paperDesc' : 'plan.files.desc')}</div>
        )}
      </div>

      {files && files.length > 0 ? (
        <div className={styles.fileGrid}>
          {files.map((f) => (
            <div key={f.id} className={styles.fileTile}>
              <Thumb file={f} onOpen={() => void open(f)} />
              {!paper && (
                <span className={styles.fileKind}>{tDyn(`plan.files.kind${f.kind}`, f.kind)}</span>
              )}
              {canEdit && (
                <button
                  type="button"
                  className={styles.fileDel}
                  onClick={() => setRemoving(f)}
                  aria-label={`${t('plan.files.remove')} — ${f.fileName}`}
                >
                  <Trash2 size={16} />
                </button>
              )}
              <div className={styles.fileMeta}>
                {t('plan.files.by', { v0: f.uploadedBy, v1: fmtDateTime(f.createdAt) })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.emptyText}>{t('plan.files.empty')}</div>
      )}

      {canEdit && (
        <>
          {!paper && (
            <div className={styles.kinds} role="group" aria-label={t('plan.files.title')}>
              {KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={styles.kind}
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                >
                  {t(`plan.files.kind${k}`)}
                </button>
              ))}
            </div>
          )}
          <div className={styles.fileBtns}>
            <Button
              variant="primary"
              leftIcon={<Camera size={18} />}
              disabled={busy}
              onClick={() => cameraRef.current?.click()}
            >
              {busy ? t('plan.files.uploading') : t('plan.files.camera')}
            </Button>
            <Button
              variant="outline"
              leftIcon={<FolderOpen size={18} />}
              disabled={busy}
              onClick={() => pickRef.current?.click()}
            >
              {t('plan.files.pick')}
            </Button>
          </div>
          <input
            ref={cameraRef}
            className={styles.hiddenInput}
            type="file"
            accept="image/*"
            capture="environment"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => void upload(e.target.files)}
          />
          <input
            ref={pickRef}
            className={styles.hiddenInput}
            type="file"
            accept="image/*,application/pdf"
            multiple
            tabIndex={-1}
            aria-hidden
            onChange={(e) => void upload(e.target.files)}
          />
        </>
      )}

      {viewing &&
        createPortal(
          <button
            type="button"
            className={styles.viewer}
            onClick={() => setViewing(null)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') setViewing(null);
            }}
            aria-label={t('plan.close')}
            autoFocus
          >
            <img src={viewing} alt="" />
          </button>,
          document.body,
        )}
      <ConfirmModal
        open={!!removing}
        title={t('plan.files.remove')}
        message={t('plan.files.removeAsk')}
        confirmLabel={t('plan.files.remove')}
        danger
        onConfirm={() => void remove()}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
