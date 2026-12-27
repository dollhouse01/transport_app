import type { IdentityType } from '@/api/contract';

export const IDENTITY_TYPES: { value: IdentityType; label: string }[] = [
  { value: 'nin', label: 'NIN' }, { value: 'passport', label: 'International passport' }, { value: 'voters_card', label: "Voter's card" },
];

export function identityNumberError(type: IdentityType, number: string): string | null {
  if (type === 'nin') return /^\d{11}$/.test(number.trim()) ? null : 'A NIN has 11 digits.';
  return number.trim().length >= 6 ? null : 'Enter the number on your ID.';
}
