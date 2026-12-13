/**
 * 통인 FIELD 공통 입력 부품 — 화면은 '@web/components/ui'를 바로 쓰지 말고 여기('./ui')에서 가져온다.
 * 바탕은 works 공통 부품 그대로이고, 현장 앱 규격만 덧입힌다.
 *  - 높이: 모든 입력칸·드롭다운·날짜·검색·주소 칸이 같은 높이(--fd-control-h, field-ui.css)
 *  - 포커스: 진한 검은 테두리
 *  - 날짜: 손 없는 날을 기본으로 표시
 * 크기(size) 값은 받지 않는다 — 규격이 하나라 화면마다 다르게 고르지 않게.
 */
import type { ComponentProps } from 'react';
import {
  DatePicker as WebDatePicker,
  Input as WebInput,
  PhoneInput as WebPhoneInput,
  SearchInput as WebSearchInput,
  Select as WebSelect,
  Textarea as WebTextarea,
} from '@web/components/ui';
import { AddressField as WebAddressField } from '@web/components/ui/AddressField';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type InputProps = Omit<ComponentProps<typeof WebInput>, 'inputSize'>;
export function Input({ className, ...p }: InputProps) {
  return <WebInput inputSize="lg" className={cx('fd-control', className)} {...p} />;
}

type PhoneProps = Omit<ComponentProps<typeof WebPhoneInput>, 'inputSize'>;
export function PhoneInput({ className, ...p }: PhoneProps) {
  return <WebPhoneInput inputSize="lg" className={cx('fd-control', className)} {...p} />;
}

type SelectProps = Omit<ComponentProps<typeof WebSelect>, 'size'>;
export function Select({ className, ...p }: SelectProps) {
  return <WebSelect size="lg" className={cx('fd-control', className)} {...p} />;
}

type TextareaProps = ComponentProps<typeof WebTextarea>;
export function Textarea({ className, ...p }: TextareaProps) {
  return <WebTextarea className={cx('fd-textarea', className)} {...p} />;
}

type SearchProps = ComponentProps<typeof WebSearchInput>;
export function SearchInput({ className, ...p }: SearchProps) {
  return <WebSearchInput className={cx('fd-search', className)} {...p} />;
}

type DateProps = Omit<ComponentProps<typeof WebDatePicker>, 'size'>;
/** 날짜 고르기 — 손 없는 날 기본 표시(끄려면 sonEomneun={false}) */
export function DatePicker({ className, sonEomneun = true, ...p }: DateProps) {
  return <WebDatePicker className={cx('fd-date', className)} sonEomneun={sonEomneun} {...p} />;
}

/** 주소(카카오 우편번호 검색 + 상세주소) — 높이·글자 규격은 field-ui.css의 .address-field */
export const AddressField = WebAddressField;
