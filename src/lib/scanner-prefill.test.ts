import { describe, expect, it } from 'vitest';
import {
  resolveIdentityNames,
  resolveMatchingPhoneCountry,
  toIdentityMetadataSnapshot,
} from '@/lib/scanner-prefill';
import type { ScanIdentityResult } from '@/lib/scanner-types';
import { COUNTRY_PHONE_CONFIGS } from '@/lib/phone-validation';

const SAMPLE_QUALITY = {
  blurScore: 120,
  blurWarning: false,
  glareRatio: 0.01,
  glareWarning: false,
  croppedToDocument: true,
};

describe('scanner prefill helpers', () => {
  it('normalizes MRZ/OCR names and maps nationality to COUNTRY_PHONE_CONFIGS', () => {
    const idRes: ScanIdentityResult = {
      documentType: 'passport',
      extractionSource: 'mrz',
      firstName: 'NARDOS',
      lastName: 'NEGA',
      fullName: 'NARDOS NEGA',
      documentNumber: 'EP1234567',
      nationalityCode: 'ETH',
      nationalityAlpha2: 'ET',
      dialCode: '+251',
      issuingCountryCode: 'ETH',
      dateOfBirth: '1994-05-12',
      expiryDate: '2031-08-20',
      expired: false,
      sex: 'F',
      mrzValid: true,
      confidence: 0.96,
      quality: SAMPLE_QUALITY,
      warnings: [],
    };

    expect(resolveIdentityNames(idRes)).toEqual({
      firstName: 'Nardos',
      lastName: 'Nega',
      fullName: 'Nardos Nega',
    });
    expect(resolveMatchingPhoneCountry(idRes, COUNTRY_PHONE_CONFIGS)?.code).toBe(
      'ET',
    );

    const meta = toIdentityMetadataSnapshot(idRes);
    expect(meta).toEqual({
      documentType: 'passport',
      extractionSource: 'mrz',
      nationalityCode: 'ETH',
      issuingCountryCode: 'ETH',
      expired: false,
      mrzValid: true,
    });
    // Must not retain documentNumber or dateOfBirth in snapshot metadata.
    expect('documentNumber' in meta).toBe(false);
    expect('dateOfBirth' in meta).toBe(false);
  });
});
