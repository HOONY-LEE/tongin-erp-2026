import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePlus, X } from 'lucide-react';
import { blobToBase64, preparePhoto } from '../photos/workPhotos';
import { Button, useToast } from '../ui';
import styles from './AsPhotos.module.css';

/** 붙이기로 고른 사진 — 줄인 뒤 화면에 먼저 보여 준다 */
interface Picked {
  url: string;
  blob: Blob;
}
const MAX_PHOTOS = 10;

/** A/S 접수·처리 기록에 붙일 사진 고르기 */
export function usePhotoPicker() {
  const { t } = useTranslation();
  const toast = useToast();
  const [picked, setPicked] = useState<Picked[]>([]);
  const [preparing, setPreparing] = useState(false);

  // 화면을 떠날 때 미리 보기 주소를 정리한다
  const ref = useRef(picked);
  ref.current = picked;
  useEffect(() => () => ref.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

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

  const clear = useCallback(() => {
    ref.current.forEach((p) => URL.revokeObjectURL(p.url));
    setPicked([]);
  }, []);

  const toBase64 = () => Promise.all(picked.map((p) => blobToBase64(p.blob)));

  return { picked, preparing, full: picked.length >= MAX_PHOTOS, pick, unpick, clear, toBase64 };
}
type Picker = ReturnType<typeof usePhotoPicker>;

/** 고른 사진 미리 보기 — X로 뺀다 */
export function PickedPhotos({ picker, disabled }: { picker: Picker; disabled?: boolean }) {
  const { t } = useTranslation();
  if (!picker.picked.length) return null;
  return (
    <div className={styles.picked}>
      {picker.picked.map((p) => (
        <span key={p.url} className={styles.pick}>
          <img src={p.url} alt={t('asx.photo')} />
          <button
            type="button"
            aria-label={t('asx.photoRemove')}
            disabled={disabled}
            onClick={() => picker.unpick(p)}
          >
            <X size={14} />
          </button>
        </span>
      ))}
    </div>
  );
}

export function PhotoButton({ picker, disabled }: { picker: Picker; disabled?: boolean }) {
  const { t } = useTranslation();
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={file}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void picker.pick(files);
        }}
      />
      <Button
        variant="outline"
        size="sm"
        disabled={disabled || picker.preparing || picker.full}
        onClick={() => file.current?.click()}
      >
        <ImagePlus size={16} />
        {t('asx.photoAdd')}
      </Button>
    </>
  );
}
