import {
    COUNTRY_PHONE_CONFIGS,
    getCountryConfig,
    validatePhoneNumber,
    type CountryPhoneConfig,
} from '@/lib/phone-validation';

export function splitFullName(raw: string): {
    fullName: string;
    firstName: string;
    lastName: string;
} {
    const cleaned = String(raw || '')
        .trim()
        .replace(/\s+/g, ' ');
    if (!cleaned) {
        return { fullName: '', firstName: '', lastName: '' };
    }
    const parts = cleaned.split(' ');
    const firstName = parts[0] || '';
    const lastName = parts.slice(1).join(' ').trim() || firstName;
    return { fullName: cleaned, firstName, lastName };
}

/**
 * Strips redundant country dial prefixes when a guest pastes or mobile-autofills
 * an international / leading-zero number into a national phone field.
 */
export function normalizeTypedNationalPhone(
    rawInput: string,
    countryCode: string,
): string {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return '';
    const config = getCountryConfig(countryCode);
    const dialDigits = config.dial.replace(/\D/g, '');
    const digitsOnly = trimmed.replace(/\D/g, '');

    if (trimmed.startsWith('+') && digitsOnly.startsWith(dialDigits)) {
        return digitsOnly.slice(dialDigits.length);
    }
    if (digitsOnly.startsWith(dialDigits) && digitsOnly.length > config.max) {
        return digitsOnly.slice(dialDigits.length);
    }
    if (trimmed.startsWith('+')) {
        return digitsOnly;
    }
    return trimmed;
}

/**
 * Parses an existing E.164, 09..., or national phone string into matching
 * country config + clean national digits without double-prefixing.
 */
export function parsePhoneToCountryAndNational(
    rawPhone?: string | null,
    fallbackCountry = 'ET',
): {
    countryCode: string;
    nationalNumber: string;
    e164: string;
} {
    const fallbackCfg = getCountryConfig(fallbackCountry);
    const trimmed = String(rawPhone || '').trim();
    if (!trimmed) {
        return { countryCode: fallbackCfg.code, nationalNumber: '', e164: '' };
    }

    const digits = trimmed.replace(/\D/g, '');
    if (!digits) {
        return { countryCode: fallbackCfg.code, nationalNumber: '', e164: '' };
    }

    // Match explicit international numbers (+... or country dial prefix beyond national length)
    const sortedConfigs: CountryPhoneConfig[] = [...COUNTRY_PHONE_CONFIGS].sort(
        (a, b) => b.dial.replace(/\D/g, '').length - a.dial.replace(/\D/g, '').length,
    );

    if (trimmed.startsWith('+')) {
        for (const cfg of sortedConfigs) {
            const dialDigits = cfg.dial.replace(/\D/g, '');
            if (digits.startsWith(dialDigits) && digits.length > dialDigits.length) {
                const nat = digits.slice(dialDigits.length);
                const check = validatePhoneNumber(nat, cfg.code);
                return {
                    countryCode: cfg.code,
                    nationalNumber: nat,
                    e164: check.normalizedE164 || `${cfg.dial}${nat.replace(/^0+/, '')}`,
                };
            }
        }
    }

    if (digits.startsWith('251') && digits.length >= 12) {
        const nat = digits.slice(3);
        const check = validatePhoneNumber(nat, 'ET');
        return {
            countryCode: 'ET',
            nationalNumber: nat,
            e164: check.normalizedE164,
        };
    }

    const check = validatePhoneNumber(trimmed, fallbackCfg.code);
    return {
        countryCode: fallbackCfg.code,
        nationalNumber: normalizeTypedNationalPhone(trimmed, fallbackCfg.code).replace(/^\+/, ''),
        e164: check.normalizedE164,
    };
}
