import { toast } from 'sonner';
import type {
  IdentityScanMetadataSnapshot,
  ScanIdentityResult,
} from '@/lib/scanner-types';

export function toIdentityMetadataSnapshot(
  res: ScanIdentityResult,
): IdentityScanMetadataSnapshot {
  return {
    documentType: res.documentType,
    extractionSource: res.extractionSource,
    nationalityCode: res.nationalityCode,
    issuingCountryCode: res.issuingCountryCode,
    expired: res.expired,
    mrzValid: res.mrzValid,
  };
}

function toDisplayCase(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function resolveIdentityNames(res: ScanIdentityResult): {
  firstName: string;
  lastName: string;
  fullName: string;
} {
  const first = res.firstName ? toDisplayCase(res.firstName) : '';
  const last = res.lastName ? toDisplayCase(res.lastName) : '';
  if (first || last) {
    const full = [first, last].filter(Boolean).join(' ');
    return { firstName: first, lastName: last, fullName: full };
  }
  const full = res.fullName ? toDisplayCase(res.fullName) : '';
  if (!full) return { firstName: '', lastName: '', fullName: '' };
  const parts = full.split(/\s+/);
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' '),
    fullName: full,
  };
}

export function resolveMatchingPhoneCountry<T extends { code: string }>(
  res: ScanIdentityResult,
  configs: readonly T[],
): T | undefined {
  const alpha2 = res.nationalityAlpha2?.toUpperCase();
  if (!alpha2) return undefined;
  return configs.find((c) => c.code === alpha2);
}

export function notifyIdentityScanOutcome(
  res: ScanIdentityResult,
  fullName: string,
): void {
  if (res.expired === true) {
    toast.warning(
      'Scanned document appears expired. Please verify your document validity.',
    );
    return;
  }
  if (fullName) {
    const label = res.documentType === 'passport' ? 'passport' : 'ID';
    toast.success(`Traveler details filled from ${label}: ${fullName}`);
  }
}
