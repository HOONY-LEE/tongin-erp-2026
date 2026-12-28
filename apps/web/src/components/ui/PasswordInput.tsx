import { forwardRef } from 'react';
import {
  PasswordInput as AkronPasswordInput,
  type PasswordInputProps as AkronPasswordInputProps,
} from '@sunghoon_lee/akron-ui';
import styles from './PasswordInput.module.css';

/**
 * 비밀번호 칸 — 앱 전체 공용. 화면에서는 akron 것을 바로 쓰지 말고 이것을 쓴다.
 * 오른쪽 눈은 지금 상태를 보여 준다: 보이면 눈, 가려져 있으면 빗금 눈(akron은 반대로 그린다).
 */
export const PasswordInput = forwardRef<HTMLInputElement, AkronPasswordInputProps>(
  function PasswordInput({ className, ...props }, ref) {
    return (
      <AkronPasswordInput
        ref={ref}
        className={[styles.pw, className].filter(Boolean).join(' ')}
        {...props}
      />
    );
  },
);
