export type BillingMonthOption = {
    key: string; // YYYY-MM
    label: string;
    from: string; // YYYY-MM-DD
    to: string; // YYYY-MM-DD
    isCurrentMonth: boolean;
};

export type HotelAccruedSummary = {
    amount: number;
    currency: string;
    booking_count: number;
    stayed_count: number;
    current_month: string;
    current_month_amount: number;
    current_month_count: number;
    as_of: string;
};

export function formatLocalYmd(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function billingMonthBounds(date: Date): {
    key: string;
    from: string;
    to: string;
} {
    const year = date.getFullYear();
    const monthIndex = date.getMonth();
    const start = new Date(year, monthIndex, 1);
    const end = new Date(year, monthIndex + 1, 0);
    return {
        key: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
        from: formatLocalYmd(start),
        to: formatLocalYmd(end),
    };
}

export function getBillingMonthOptions(
    referenceDate: Date = new Date(),
    count = 6,
): BillingMonthOption[] {
    const baseYear = referenceDate.getFullYear();
    const baseMonth = referenceDate.getMonth();
    const options: BillingMonthOption[] = [];

    for (let offset = 0; offset < count; offset += 1) {
        const d = new Date(baseYear, baseMonth - offset, 1);
        const bounds = billingMonthBounds(d);
        const monthTitle = d.toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
        });
        const prefix =
            offset === 0
                ? 'This month — '
                : offset === 1
                  ? 'Last month — '
                  : '';
        options.push({
            key: bounds.key,
            label: `${prefix}${monthTitle}`,
            from: bounds.from,
            to: bounds.to,
            isCurrentMonth: offset === 0,
        });
    }

    return options;
}

export function formatCommissionRateLabel(
    profilePercent?: number | string | null,
    effectivePercent?: number | string | null,
): string {
    const explicit =
        profilePercent != null && profilePercent !== ''
            ? Number(profilePercent)
            : NaN;
    if (Number.isFinite(explicit) && explicit > 0) {
        return `${explicit}%`;
    }

    const effective =
        effectivePercent != null && effectivePercent !== ''
            ? Number(effectivePercent)
            : 10;
    const resolved = Number.isFinite(effective) ? effective : 10;
    return `${resolved}% (default)`;
}
