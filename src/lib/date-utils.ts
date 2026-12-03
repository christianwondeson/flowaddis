/**
 * Formats a Date object to YYYY-MM-DD in local time.
 */
export function formatDateLocal(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD (or YYYY-MM-DDTHH:mm...) string into a Date object at midnight local time.
 */
export function parseDateLocal(dateStr: string): Date {
    if (!dateStr) return new Date();
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
    if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    const parsed = new Date(dateStr);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export type DateTimeParts = {
    date: string;
    hour: string;
    minute: string;
};

/** Parse a `datetime-local` (`YYYY-MM-DDTHH:mm`) or ISO datetime string into local parts. */
export function parseDateTimeParts(value?: string | null): DateTimeParts | null {
    if (!value) return null;
    const trimmed = value.trim();
    const localMatch = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(trimmed);
    if (localMatch) {
        return {
            date: localMatch[1],
            hour: localMatch[2],
            minute: localMatch[3],
        };
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return {
        date: formatDateLocal(parsed),
        hour: String(parsed.getHours()).padStart(2, '0'),
        minute: String(parsed.getMinutes()).padStart(2, '0'),
    };
}

/** Combine local `YYYY-MM-DD`, hour (`00`-`23`), and minute (`00`-`59`) into `datetime-local` format. */
export function formatDateTimeValue(
    date: string,
    hour: string,
    minute: string,
): string {
    if (!date) return '';
    return `${date}T${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

/**
 * Formats a Date object to a concise English string: e.g., "Sun, Jan 4, 2026".
 */
export function formatDateEnglish(date: Date): string {
    try {
        return date.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    } catch {
        // Fallback formatting
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
    }
}

/**
 * Convenience: Formats a YYYY-MM-DD string into English string, if possible.
 */
export function formatDateEnglishStr(dateStr?: string): string {
    if (!dateStr) return '';
    const d = parseDateLocal(dateStr);
    return formatDateEnglish(d);
}

/**
 * Formats a date range for display: "Oct 25 - Nov 1" (mockup style).
 */
export function formatDateRangeShort(checkIn?: string, checkOut?: string): string {
    if (!checkIn || !checkOut) return 'Select dates';
    const d1 = parseDateLocal(checkIn);
    const d2 = parseDateLocal(checkOut);
    const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${fmt(d1)} - ${fmt(d2)}`;
}
