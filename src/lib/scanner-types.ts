export type ScannerMode = 'identity';

export type ScannerIdentityDocType =
  | 'passport'
  | 'national_id'
  | 'residence_id'
  | 'unknown';

export interface ScannerQuality {
  blurScore: number;
  blurWarning: boolean;
  glareRatio: number;
  glareWarning: boolean;
  croppedToDocument: boolean;
}

export interface ScanIdentityResult {
  documentType: ScannerIdentityDocType;
  extractionSource: 'mrz' | 'ocr_text' | 'ai_vision' | 'hybrid' | 'none';
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  documentNumber: string | null;
  nationalityCode: string | null;
  nationalityAlpha2: string | null;
  dialCode: string | null;
  issuingCountryCode: string | null;
  dateOfBirth: string | null;
  expiryDate: string | null;
  expired: boolean | null;
  sex: 'M' | 'F' | 'X' | null;
  mrzValid: boolean | null;
  confidence: number;
  quality: ScannerQuality;
  warnings: string[];
}

export interface IdentityScanMetadataSnapshot {
  documentType: ScannerIdentityDocType;
  extractionSource: ScanIdentityResult['extractionSource'];
  nationalityCode: string | null;
  issuingCountryCode: string | null;
  expired: boolean | null;
  mrzValid: boolean | null;
}
