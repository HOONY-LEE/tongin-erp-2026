import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Input, useToast } from '@sunghoon_lee/akron-ui';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { embedPostcode, type PostcodeResult } from '../../lib/daumPostcode';
import { addrKey, type AddressPart } from './address';
import { fs } from '../../lib/fontScale';

interface Props {
  addrPrefix: string; // '' | 'from' | 'to'
  label: string;
  values: Record<string, string>;
  setField: (name: string, value: string) => void;
  required?: boolean;
  /** 상세주소 칸을 두지 않는다(지역만 필요할 때) */
  noDetail?: boolean;
}

interface GeocodeResult {
  available: boolean;
  lat: number | null;
  lng: number | null;
  sido: string | null;
  sigungu: string | null;
}

/** 카카오/다음 우편번호 검색(서비스 내 모달로 임베드) + 상세주소 + (키 있으면) 좌표 자동 보강. */
export function AddressField({ addrPrefix, label, values, setField, required, noDetail }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const downOnBackdrop = useRef(false);
  // 폰은 모달 대신 화면 전체를 채운다(열 때 화면 폭으로 정함)
  const [full, setFull] = useState(false);
  const openSearch = () => {
    setFull(window.matchMedia('(max-width: 767px)').matches);
    setSearchOpen(true);
  };
  const k = (part: AddressPart) => addrKey(addrPrefix, part);

  const applyResult = async (r: PostcodeResult) => {
    setField(k('zipcode'), r.zonecode);
    setField(k('addr'), r.roadAddress);
    setField(k('sido'), r.sido);
    setField(k('sigungu'), r.sigungu);
    // 출발지 법정동 — 동 단위 토스 순위(강남·송파 등)에 쓴다. 출발 주소에만 있다
    if (addrPrefix === 'from') setField('fromDong', r.bname ?? '');
    setField(k('lat'), '');
    setField(k('lng'), '');
    setSearchOpen(false);
    // 좌표 보강(카카오 키 있을 때만 채워짐)
    try {
      const geo = await api<GeocodeResult>('/geo/geocode', {
        method: 'POST',
        body: JSON.stringify({ query: r.roadAddress }),
      });
      if (geo.lat != null && geo.lng != null) {
        setField(k('lat'), String(geo.lat));
        setField(k('lng'), String(geo.lng));
      }
      if (geo.sido) setField(k('sido'), geo.sido);
      if (geo.sigungu) setField(k('sigungu'), geo.sigungu);
    } catch {
      // 좌표 보강 실패는 무시(주소·우편번호는 이미 저장됨)
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!searchOpen || !container) return;
    let cancelled = false;
    setBusy(true);
    // StrictMode 개발모드 이중 렌더 시 첫 번째 embed 호출이 두 번째에 밀려 iframe 요청이
    // 취소되는 것을 막기 위해 rAF로 한 틱 늦추고, cleanup에서 취소되면 아예 실행하지 않는다.
    const raf = requestAnimationFrame(() => {
      if (cancelled) return;
      embedPostcode(container, (r) => {
        if (!cancelled) void applyResult(r);
      })
        .catch((e) => {
          if (cancelled) return;
          toast({ type: 'error', title: (e as Error).message });
          setSearchOpen(false);
        })
        .finally(() => {
          if (!cancelled) setBusy(false);
        });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [searchOpen]);

  const zipcode = values[k('zipcode')] ?? '';
  const addr = values[k('addr')] ?? '';
  const addrDisplay = addr ? (zipcode ? `${addr} (${zipcode})` : addr) : '';

  return (
    <div className="address-field" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span className="address-field__label" style={{ fontSize: fs(13), fontWeight: 500 }}>
        {label}
        {required && <span style={{ color: 'var(--ark-color-primary-500)' }}> *</span>}
      </span>
      <div
        className="address-field__trigger"
        role="button"
        tabIndex={0}
        onClick={() => openSearch()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openSearch();
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          height: 36,
          padding: '0 12px',
          border: '1px solid var(--ark-color-border)',
          borderRadius: 'var(--control-radius, 8px)',
          fontSize: 'var(--ark-font-size-sm)',
          color: addrDisplay ? 'var(--ark-color-text)' : 'var(--ark-color-text-tertiary)',
          background: 'var(--ark-color-bg)',
          cursor: 'pointer',
        }}
      >
        {addrDisplay || t('address.search')}
      </div>
      {!noDetail && (
        <Input
          value={values[k('addrDetail')] ?? ''}
          placeholder={t('address.detail')}
          onChange={(e) => setField(k('addrDetail'), e.target.value)}
        />
      )}

      {searchOpen &&
        createPortal(
          <div
            // 바깥 모달(FormModal 등 Radix Dialog) 위에 한 겹 더 뜨는 모달이다.
            // 바깥 모달은 document에서 '바깥 누름'(pointerdown)과 포커스 이동(focusin)을 지켜보다가
            // 자기 밖이면 닫거나 포커스를 도로 빼앗는다 — 태블릿(iOS)에서는 이 때문에 우편번호 iframe의
            // 결과를 눌러도 선택이 씹힐 수 있어, 이 모달 안에서 생긴 이벤트는 바깥으로 올려 보내지 않는다.
            onPointerDownCapture={(e) => {
              downOnBackdrop.current = e.target === e.currentTarget;
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onFocus={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') setSearchOpen(false);
            }}
            // 배경을 누르고 뗀 경우에만 닫는다(키보드가 내려가며 화면이 움직여 생기는 엉뚱한 클릭 방지)
            onClick={(e) => {
              if (e.target === e.currentTarget && downOnBackdrop.current) setSearchOpen(false);
              downOnBackdrop.current = false;
            }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 2000,
              background: full ? 'var(--ark-color-bg)' : 'rgba(0, 0, 0, 0.5)',
              display: 'flex',
              // 태블릿·PC는 화면 가운데 모달, 폰은 화면 전체
              alignItems: full ? 'stretch' : 'center',
              justifyContent: 'center',
              padding: full ? 0 : 24,
              // 이 모달을 여는 FormModal(Radix Dialog)이 열려 있는 동안 배경 상호작용을 막으려고
              // document.body에 pointer-events:none을 걸어둔다. body의 직계 자식으로 포털되는
              // 이 오버레이는 그 값을 그대로 상속해 버튼도 임베드된 iframe도 클릭이 전혀 먹지
              // 않게 되므로, 명시적으로 auto를 되돌려줘야 한다.
              pointerEvents: 'auto',
              touchAction: 'manipulation',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: full ? '100%' : 460,
                maxWidth: full ? '100%' : '90vw',
                height: full ? '100dvh' : undefined,
                paddingTop: full ? 'env(safe-area-inset-top, 0px)' : undefined,
                paddingBottom: full ? 'env(safe-area-inset-bottom, 0px)' : undefined,
                background: 'var(--ark-color-bg)',
                borderRadius: full ? 0 : 12,
                boxShadow: full ? 'none' : 'var(--ark-shadow-lg, 0 10px 40px rgba(0,0,0,0.2))',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 16px',
                  borderBottom: '1px solid var(--ark-color-border)',
                }}
              >
                <span style={{ fontSize: fs(15), fontWeight: 600 }}>{t('address.search')}</span>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: full ? 44 : 26,
                    height: full ? 44 : 26,
                    margin: full ? -9 : 0,
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--ark-color-text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  <X size={full ? 22 : 16} />
                </button>
              </div>
              <div
                style={{
                  width: '100%',
                  height: full ? undefined : 'min(460px, calc(100dvh - 140px))',
                  flex: full ? 1 : undefined,
                  minHeight: 0,
                  position: 'relative',
                }}
              >
                {busy && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--ark-color-text-tertiary)',
                      fontSize: fs(13),
                    }}
                  >
                    {t('ui.loading')}
                  </div>
                )}
                <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
