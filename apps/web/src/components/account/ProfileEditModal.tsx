import { useTranslation } from 'react-i18next';
import { FormModal, useToast } from '../ui';
import type { FormField } from '../ui/types';
import { api, ApiError } from '../../lib/api';

/** 본인이 고칠 수 있는 칸 — 직책·소속·사번은 인사 담당이 고친다 */
const KEYS = [
  'phone',
  'email',
  'zipcode',
  'addr',
  'addrDetail',
  'birthDate',
  'emergencyName',
  'emergencyRelation',
  'emergencyPhone',
] as const;
export type MyProfile = { id: string } & Partial<Record<(typeof KEYS)[number], string | null>>;

/** 내 프로필 수정 — 통인 WORKS 프로필 화면과 통인현장앱 설정에서 같이 쓴다 */
export function ProfileEditModal<T extends MyProfile>({
  profile,
  open,
  onOpenChange,
  onSaved,
}: {
  profile: T;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (next: T) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const fields: FormField[] = [
    { name: 'phone', label: t('profile.f.phone'), type: 'tel' },
    { name: 'email', label: t('profile.f.email') },
    { name: 'address', label: t('profile.f.address'), type: 'address', addrPrefix: '' },
    { name: 'birthDate', label: t('employees.birthDate'), type: 'date' },
    { name: 'emergencyName', label: t('employees.emergencyName'), pairWithNext: true },
    { name: 'emergencyRelation', label: t('employees.relation') },
    { name: 'emergencyPhone', label: t('employees.emergencyPhone'), type: 'tel' },
  ];
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={t('profile.editTitle')}
      size="sm"
      fields={fields.map((f) => ({ ...f, alwaysShow: true }))}
      initialValues={{
        ...Object.fromEntries(KEYS.map((k) => [k, profile[k] ?? ''])),
        birthDate: profile.birthDate?.slice(0, 10) ?? '',
      }}
      onSubmit={async (v) => {
        try {
          const next = await api<T>(`/employees/${profile.id}/profile`, {
            method: 'PATCH',
            body: JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, v[k] || null]))),
          });
          toast({ type: 'success', title: t('profile.saved') });
          onSaved(next);
        } catch (e) {
          toast({
            type: 'error',
            title: e instanceof ApiError ? e.message : t('profile.saveFailed'),
          });
          throw e;
        }
      }}
    />
  );
}
