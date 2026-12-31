import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@sunghoon_lee/akron-ui';
import { SearchInput } from './SearchInput';

/**
 * 검색칸 + 조회 버튼 — 목록 화면 공용. 치는 동안에는 목록을 건드리지 않고,
 * 조회를 누르거나 Enter를 쳐야 onSubmit을 부른다.
 * 치는 중인 글자는 이 안에만 두어 글자마다 목록이 다시 그려지지(깜빡이지) 않는다.
 */
export function SearchBox({
  value,
  onSubmit,
  onDraft,
  pending,
  placeholder,
  ariaLabel,
  width,
}: {
  /** 지금 목록에 적용된 검색어 */
  value: string;
  onSubmit: (text: string) => void;
  /** 치는 중인 글자를 알아야 할 때(필터 창의 조회와 함께 적용) — 여기서 화면을 다시 그리지 말 것 */
  onDraft?: (text: string) => void;
  /** 검색어 말고도 아직 조회하지 않은 조건이 있다 */
  pending?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  width?: number;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  const change = (v: string) => {
    setText(v);
    onDraft?.(v);
  };
  // 밖에서 검색어가 바뀌면(조건 지우기·다른 화면에서 온 조건) 칸도 맞춘다
  useEffect(() => change(value), [value]);
  return (
    <div className="search-box" style={width ? { width } : undefined}>
      <SearchInput
        value={text}
        onChange={change}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        onKeyDown={(e) => {
          // 한글을 조합하는 중의 Enter도 한 번에 — 칸에 보이는 글자 그대로 조회한다
          if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter')
            onSubmit(e.currentTarget.value);
        }}
      />
      <Button
        variant={pending || text.trim() !== value.trim() ? 'primary' : 'outline'}
        size="sm"
        onClick={() => onSubmit(text)}
      >
        {t('filter.run')}
      </Button>
    </div>
  );
}
