import type { ComboboxOption } from '@sunghoon_lee/akron-ui';
import { Badge } from '@sunghoon_lee/akron-ui';
import i18n from '../../i18n';

/** 검색해 고르는 목록(Combobox)의 한 줄 — 새로 등록된 것이면 이름 옆에 '새 상품' 태그 */
export function renderNewOption(o: ComboboxOption & { isNew?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <span>{o.label}</span>
      {o.isNew && (
        <Badge variant="subtle" color="success" size="sm">
          {i18n.t('ui.newProduct')}
        </Badge>
      )}
    </span>
  );
}
