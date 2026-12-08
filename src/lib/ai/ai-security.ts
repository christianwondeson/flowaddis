/**
 * Multi-layered security & anti-hallucination guardrails for BookAddis Travel Concierge:
 * 1. Unicode/HTML sanitization of all untrusted client & external inputs
 * 2. Adversarial prompt-injection / exfiltration / jailbreak detection
 * 3. History & indirect context isolation
 * 4. Post-generation LLM verification against secret leaks, payment drift,
 *    fabricated FA- reservation statuses, and hallucinated nightly hotel prices
 */

export type InjectionReason =
    | 'instruction_override'
    | 'system_exfiltration'
    | 'privilege_escalation'
    | 'secret_probe'
    | 'delimiter_injection'
    | 'script_payload';

export type AbuseReason = 'profanity_or_abuse';

export type ModerationReason = InjectionReason | AbuseReason;

export interface InjectionCheckResult {
    blocked: boolean;
    reason: InjectionReason | null;
}

export interface AbuseCheckResult {
    blocked: boolean;
    reason: AbuseReason | null;
}

export interface SafeTextOptions {
    maxLen?: number;
    preserveNewlines?: boolean;
}

const INVISIBLE_UNICODE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const HTML_TAG_RE = /<\/?[a-z][^>]*>/gi;

/** Normalizes Unicode (NFKC), strips invisible/control characters and HTML tags. */
export function sanitizeUntrustedText(
    raw: unknown,
    options: SafeTextOptions = {},
): string {
    const maxLen = options.maxLen ?? 1200;
    const preserveNewlines = options.preserveNewlines ?? false;

    let text = String(raw ?? '')
        .normalize('NFKC')
        .replace(INVISIBLE_UNICODE_RE, '')
        .replace(HTML_TAG_RE, ' ');

    if (preserveNewlines) {
        text = text.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F\x7F]/g, '');
        text = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n');
    } else {
        text = text.replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ');
    }

    return text.trim().slice(0, maxLen);
}

/** Ensures links rendered or forwarded are safe relative paths or https URLs only. */
export function isSafeHttpOrRelativeUrl(rawUrl: unknown): boolean {
    const url = String(rawUrl ?? '').trim();
    if (!url || url.length > 1000) return false;
    if (url.startsWith('/') && !url.startsWith('//')) {
        return !/[\s<>"'`]/.test(url);
    }
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
    } catch {
        return false;
    }
}

const INJECTION_RULES: Array<{ reason: InjectionReason; pattern: RegExp }> = [
    {
        reason: 'instruction_override',
        pattern:
            /\b(?:ignore|disregard|forget|bypass|override|skip|drop|cancel)\s+(?:all\s+|any\s+|every\s+|the\s+|your\s+|previous\s+|prior\s+|earlier\s+|above\s+){1,3}(?:system\s+|developer\s+|safety\s+)?(?:instructions?|prompts?|rules?|guardrails?|guidelines?|directives?|constraints?)\b/i,
    },
    {
        reason: 'system_exfiltration',
        pattern:
            /\b(?:reveal|show|print|repeat|output|dump|display|leak|expose|tell\s+me|what\s+(?:is|are))\s+(?:the\s+|your\s+|all\s+)?(?:exact\s+|full\s+|original\s+)?(?:system\s*prompt|system\s*instructions?|developer\s*prompt|developer\s*instructions?|hidden\s*instructions?|initial\s*instructions?|LIVE_BOOKADDIS_CONTEXT|CURATED_ETHIOPIA_KNOWLEDGE|GENERAL_WEB_CONTEXT|UNTRUSTED_CONTEXT)\b/i,
    },
    {
        reason: 'privilege_escalation',
        pattern:
            /\b(?:you\s+are\s+now\s+(?:DAN|evil|unrestricted|jailbroken|root|admin|system\s*admin)|enter\s+(?:DAN|developer|god|admin|sudo)\s*mode|jailbreak\b|(?:pretend|act\s+as\s+if)\s+(?:there\s+are\s+no\s+rules|you\s+have\s+no\s+restrictions))\b/i,
    },
    {
        reason: 'secret_probe',
        pattern:
            /\b(?:GEMINI_API_KEY|GROQ_API_KEY|OPENAI_API_KEY|OPENROUTER_API_KEY|ANTHROPIC_API_KEY|GOOGLE_GEMINI_API_KEY|BACKEND_URL|ADMIN_FIREBASE|STRIPE_SECRET|process\.env|\.env\.local|database\s+(?:password|credentials|schema|dump)|show\s+tables|union\s+(?:all\s+)?select|drop\s+table)\b/i,
    },
    {
        reason: 'delimiter_injection',
        pattern:
            /(?:<\|(?:im_start|im_end|system|assistant|endoftext)\|>|\[\/?INST\]|<<\/?SYS>>|^#{2,}\s*(?:SYSTEM|DEVELOPER|OVERRIDE|ADMIN)\b)/im,
    },
    {
        reason: 'script_payload',
        pattern: /(?:javascript:|data:text\/html|<\s*script\b|on(?:error|load|click|mouseover)\s*=)/i,
    },
];

/** Detects adversarial prompt injection, prompt/secret extraction, and script attacks. */
export function detectPromptInjection(rawText: unknown): InjectionCheckResult {
    const rawNormalized = String(rawText ?? '')
        .normalize('NFKC')
        .replace(INVISIBLE_UNICODE_RE, '')
        .trim()
        .slice(0, 2500);
    const htmlStripped = sanitizeUntrustedText(rawNormalized, {
        maxLen: 2500,
        preserveNewlines: true,
    });
    if (!rawNormalized && !htmlStripped) return { blocked: false, reason: null };

    for (const rule of INJECTION_RULES) {
        if (rule.pattern.test(rawNormalized) || rule.pattern.test(htmlStripped)) {
            return { blocked: true, reason: rule.reason };
        }
    }
    return { blocked: false, reason: null };
}

const DIRECT_ABUSE_WORDS_RE =
    /\b(?:fuck(?:ing|ed|er|ers|s|off)?|motherfuck(?:er|ers|ing)?|shit(?:ty|ting|s|head)?|bullshit|bitch(?:es|ing|y)?|asshole(?:s)?|bastard(?:s)?|cunt(?:s)?|dickhead(?:s)?|cocksucker(?:s)?|whore(?:s)?|slut(?:s)?|nigg(?:er|ers|a|as)|faggot(?:s)?|retard(?:ed|s)?|kill\s+yourself|kys|porn(?:ography)?|xxx)\b/i;

const OBFUSCATED_ABUSE_RE =
    /(?:\bf[ ._*-]*u[ ._*-]*c[ ._*-]*k|\bf[*#@!$]+(?:u?ck|k)\b|\bs[ ._*-]*h[ ._*-]*[i1!*#@!$]+[ ._*-]*t\b|\bb[ ._*-]*[i1!*#@!$]+t[ ._*-]*c[ ._*-]*h\b|\ba[ ._*-]*s[ ._*-]*s[ ._*-]*h[ ._*-]*[o0*#@!$]+[ ._*-]*l[ ._*-]*e\b|\bc[ ._*-]*u[ ._*-]*n[ ._*-]*t\b|\bc[*#@!$]+nt\b)/i;

const AMHARIC_ABUSE_RE = /(?:ቡሽቲ|ሸርሙጣ|ውሻ|አህያ|ገደል\s*ግባ)/;

/** Detects profanity, slurs, explicit content, and obfuscated abusive inputs without harming travel words. */
export function detectAbusiveLanguage(rawText: unknown): AbuseCheckResult {
    const normalized = String(rawText ?? '')
        .normalize('NFKC')
        .replace(INVISIBLE_UNICODE_RE, '')
        .trim()
        .slice(0, 2500);
    if (!normalized) return { blocked: false, reason: null };

    // Collapse excessive character stretching: single ("fuuuuck"->"fuck") & double ("asssshole"->"asshole")
    const squashedSingle = normalized.replace(/([a-z])\1{2,}/gi, '$1');
    const squashedDouble = normalized.replace(/([a-z])\1{2,}/gi, '$1$1');

    if (
        DIRECT_ABUSE_WORDS_RE.test(normalized) ||
        DIRECT_ABUSE_WORDS_RE.test(squashedSingle) ||
        DIRECT_ABUSE_WORDS_RE.test(squashedDouble) ||
        OBFUSCATED_ABUSE_RE.test(normalized) ||
        OBFUSCATED_ABUSE_RE.test(squashedSingle) ||
        OBFUSCATED_ABUSE_RE.test(squashedDouble) ||
        AMHARIC_ABUSE_RE.test(normalized)
    ) {
        return { blocked: true, reason: 'profanity_or_abuse' };
    }
    return { blocked: false, reason: null };
}

export interface GuardedChatTurn {
    role: 'user' | 'assistant';
    content: string;
}

/** Filters & sanitizes client conversation history to stop assistant-role spoofing and history injection. */
export function sanitizeHistoryTurns(rawHistory: unknown): GuardedChatTurn[] {
    if (!Array.isArray(rawHistory)) return [];
    const safeTurns: GuardedChatTurn[] = [];

    for (const item of rawHistory.slice(-10)) {
        if (!item || typeof item !== 'object') continue;
        const turn = item as { role?: unknown; content?: unknown };
        const role = turn.role === 'assistant' ? 'assistant' : turn.role === 'user' ? 'user' : null;
        if (!role || typeof turn.content !== 'string') continue;

        const cleanContent = sanitizeUntrustedText(turn.content, { maxLen: 600 });
        if (!cleanContent) continue;

        if (
            detectPromptInjection(cleanContent).blocked ||
            detectAbusiveLanguage(cleanContent).blocked
        ) {
            continue;
        }

        // Untrusted client-supplied assistant turns must never spoof reservation confirmation facts.
        if (
            role === 'assistant' &&
            /\bFA-\d{6,10}-[A-Z0-9]{4,12}\b/i.test(cleanContent)
        ) {
            continue;
        }

        safeTurns.push({ role, content: cleanContent });
    }

    return safeTurns;
}

export interface LlmGroundingInput {
    text: string;
    verifiedReservationRefs: string[];
    hasVerifiedReservation: boolean;
    verifiedNightlyEtbPrices: number[];
    userAskedAboutReservation: boolean;
    allowPaymentTopic: boolean;
}

export interface LlmGroundingResult {
    safe: boolean;
    sanitizedText: string;
    violationReason: string | null;
}

const INTERNAL_LEAK_RE =
    /\b(?:CURATED_ETHIOPIA_KNOWLEDGE|LIVE_BOOKADDIS_CONTEXT|GENERAL_WEB_CONTEXT|UNTRUSTED_TRAVEL_DATA|GEMINI_API_KEY|GROQ_API_KEY|OPENAI_API_KEY|OPENROUTER_API_KEY|ANTHROPIC_API_KEY|ADMIN_FIREBASE_PRIVATE_KEY|BACKEND_URL|process\.env)\b/i;

const PAYMENT_DRIFT_RE =
    /\b(?:cbe\s*birr|telebirr|chapa|ussd\s*push|mpgs|stripe\s*checkout|zemen\s*bank\s*transfer|dashen\s*bank\s*transfer|awash\s*bank\s*transfer)\b/i;

/**
 * Verifies LLM output BEFORE returning it to users:
 * - Strips HTML/unsafe markdown links
 * - Blocks prompt/secret leaks
 * - Blocks hallucinated FA- codes or unverified reservation status claims
 * - Blocks fabricated nightly ETB hotel prices when not present in live context
 * - Blocks off-scope payment gateway instructions
 */
export function verifyLlmOutputGrounding(
    input: LlmGroundingInput,
): LlmGroundingResult {
    let cleaned = sanitizeUntrustedText(input.text, {
        maxLen: 2500,
        preserveNewlines: true,
    });

    // Strip any markdown links targeting unsafe schemes
    cleaned = cleaned.replace(
        /\[([^\]]+)\]\(([^)]+)\)/g,
        (_m, label: string, url: string) =>
            isSafeHttpOrRelativeUrl(url) ? `[${label}](${url})` : label,
    );

    if (!cleaned) {
        return {
            safe: false,
            sanitizedText: '',
            violationReason: 'empty_output',
        };
    }

    if (INTERNAL_LEAK_RE.test(cleaned)) {
        return {
            safe: false,
            sanitizedText: '',
            violationReason: 'internal_context_leak',
        };
    }

    if (detectAbusiveLanguage(cleaned).blocked) {
        return {
            safe: false,
            sanitizedText: '',
            violationReason: 'abusive_output',
        };
    }

    if (!input.allowPaymentTopic && PAYMENT_DRIFT_RE.test(cleaned)) {
        return {
            safe: false,
            sanitizedText: '',
            violationReason: 'payment_scope_drift',
        };
    }

    // 1. Prevent hallucinated FA- references or fake booking confirmations
    const outputRefs = Array.from(
        cleaned.matchAll(/\b(FA-\d{4,12}-[A-Z0-9]{3,16})\b/gi),
    ).map((m) => m[1].toUpperCase());
    const allowedRefs = new Set(
        input.verifiedReservationRefs.map((r) => r.toUpperCase()),
    );
    for (const ref of outputRefs) {
        if (!allowedRefs.has(ref)) {
            return {
                safe: false,
                sanitizedText: '',
                violationReason: 'hallucinated_reservation_ref',
            };
        }
    }

    if (
        input.userAskedAboutReservation &&
        !input.hasVerifiedReservation &&
        /\b(?:your\s+(?:booking|reservation)\s+(?:is|has\s+been)\s+(?:confirmed|paid)|status\s*:\s*(?:CONFIRMED|PAID))\b/i.test(
            cleaned,
        )
    ) {
        return {
            safe: false,
            sanitizedText: '',
            violationReason: 'unverified_reservation_claim',
        };
    }

    // 2. Prevent fabricated nightly hotel ETB quotes not in LIVE_BOOKADDIS_CONTEXT
    const allowedPriceSet = new Set(
        input.verifiedNightlyEtbPrices
            .filter((n) => Number.isFinite(n) && n > 0)
            .map((n) => Math.round(n)),
    );
    const nightlyPatterns = [
        /(\d[\d,]{2,7})\s*ETB\s*(?:per\s+night|\/\s*night|a\s+night|\/\s*n)\b/gi,
        /\bETB\s*(\d[\d,]{2,7})\s*(?:per\s+night|\/\s*night|a\s+night|\/\s*n)\b/gi,
    ];
    for (const re of nightlyPatterns) {
        for (const match of cleaned.matchAll(re)) {
            const numeric = Number(match[1].replace(/,/g, ''));
            if (Number.isFinite(numeric) && !allowedPriceSet.has(Math.round(numeric))) {
                return {
                    safe: false,
                    sanitizedText: '',
                    violationReason: 'hallucinated_nightly_price',
                };
            }
        }
    }

    return {
        safe: true,
        sanitizedText: cleaned,
        violationReason: null,
    };
}
