import { useTranslation } from 'react-i18next';
import { DEFAULT_MENU_LAYOUT, menuDef } from '@tongin/shared';
import { useMenuLabel } from '../../lib/menu';
import { Checkbox } from '../ui';
import styles from './menuPicker.module.css';

interface Props {
  /** 고른 메뉴 key */
  value: string[];
  onChange: (keys: string[]) => void;
  disabled?: boolean;
}

/** 팀에 보일 메뉴 고르기 — 묶음과 순서는 모두 같아서(고정) 켜고 끄기만 한다 */
export function MenuPicker({ value, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const label = useMenuLabel();
  const on = new Set(value);
  const toggle = (keys: string[], add: boolean) =>
    onChange(add ? [...new Set([...value, ...keys])] : value.filter((k) => !keys.includes(k)));
  return (
    <div className={styles.groups}>
      {DEFAULT_MENU_LAYOUT.groups.map((g) => {
        const n = g.items.filter((k) => on.has(k)).length;
        return (
          <section key={g.label} className={styles.group}>
            <Checkbox
              className={styles.head}
              checked={n === g.items.length ? true : n ? 'indeterminate' : false}
              disabled={disabled}
              onCheckedChange={() => toggle(g.items, n < g.items.length)}
              label={`${t(`menuGroup.${g.label}`, { defaultValue: g.label })} ${n}/${g.items.length}`}
            />
            <div className={styles.items}>
              {g.items.map((k) => (
                <Checkbox
                  key={k}
                  checked={on.has(k)}
                  disabled={disabled}
                  onCheckedChange={(v) => toggle([k], v === true)}
                  label={label(k)}
                  description={menuDef(k)?.desc}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
