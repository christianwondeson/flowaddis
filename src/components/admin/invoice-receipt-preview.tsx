'use client';

import {
    CheckCircle2,
    Clock,
    AlertTriangle,
    ExternalLink,
    FileText,
    Receipt,
    XCircle,
} from 'lucide-react';
import { formatAdminDate, formatAdminDateTime } from '@/lib/admin-date-format';
import { cn } from '@/lib/utils';

export type VendorPaymentDetails = {
    bank_name: string;
    account_number: string | null;
    account_name: string;
    telebirr_merchant_id: string | null;
    cbe_birr_short_code: string | null;
    cbe_birr_enabled: boolean;
};

export type CommissionInvoiceRecord = {
    id: string;
    hotel_id?: string;
    hotel_name?: string | null;
    kind?: string;
    status: string;
    amount: number;
    currency: string;
    payment_reference: string;
    payment_channel?: string | null;
    provider_transaction_id?: string | null;
    failure_reason?: string | null;
    period_start?: string | null;
    period_end?: string | null;
    paid_at?: string | null;
    created_at: string;
    due_by?: string | null;
    booking_count?: number | null;
    receipt_status?: 'submitted' | 'approved' | 'rejected' | null;
    receipt_url?: string | null;
    receipt_reference?: string | null;
    receipt_channel?: string | null;
    receipt_amount?: number | null;
    receipt_paid_date?: string | null;
    receipt_notes?: string | null;
    receipt_submitted_at?: string | null;
    receipt_submitted_by?: string | null;
    receipt_reviewed_at?: string | null;
    receipt_reviewed_by?: string | null;
    receipt_rejection_reason?: string | null;
};

export const PAYMENT_CHANNEL_OPTIONS = [
    { value: 'cbe_transfer', label: 'Commercial Bank of Ethiopia (CBE Transfer)' },
    { value: 'bank_transfer', label: 'Interbank / EFT Transfer' },
    { value: 'telebirr', label: 'Telebirr' },
    { value: 'cbe_birr', label: 'CBE Birr (Manual Transfer)' },
    { value: 'other_bank', label: 'Other Ethiopian Bank' },
] as const;

export function formatPaymentChannelLabel(channel?: string | null): string {
    switch ((channel || '').toLowerCase()) {
        case 'cbe_transfer':
            return 'CBE Bank Transfer';
        case 'bank_transfer':
            return 'Bank Transfer';
        case 'telebirr':
            return 'Telebirr';
        case 'cbe_birr':
            return 'CBE Birr';
        case 'other_bank':
            return 'Other Bank Transfer';
        default:
            return channel || 'Bank Transfer';
    }
}

export function isSafeHttpOrRelativeUrl(url?: string | null): url is string {
    if (!url) return false;
    const trimmed = url.trim();
    return (
        trimmed.startsWith('https://') ||
        trimmed.startsWith('http://') ||
        trimmed.startsWith('/')
    );
}

export function isPdfReceiptUrl(url?: string | null): boolean {
    if (!url) return false;
    return /\.pdf($|\?)/i.test(url.trim());
}

export function InvoiceStatusBadge({ inv }: { inv: CommissionInvoiceRecord }) {
    if (inv.status === 'paid') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Paid
            </span>
        );
    }

    if (inv.receipt_status === 'submitted') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200">
                <Receipt className="w-3.5 h-3.5 text-sky-600" />
                Receipt under review
            </span>
        );
    }

    if (inv.receipt_status === 'rejected') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                Receipt rejected
            </span>
        );
    }

    const overdue =
        inv.status !== 'paid' &&
        Boolean(inv.due_by && new Date(inv.due_by) < new Date());
    if (overdue) {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                Overdue ({formatAdminDate(inv.due_by)})
            </span>
        );
    }

    return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            {inv.due_by ? `Due by ${formatAdminDate(inv.due_by)}` : 'Pending'}
        </span>
    );
}

export function InvoiceReceiptDetailsCard({
    inv,
    className,
}: {
    inv: CommissionInvoiceRecord;
    className?: string;
}) {
    const safeUrl = isSafeHttpOrRelativeUrl(inv.receipt_url)
        ? inv.receipt_url
        : null;
    if (!safeUrl && !inv.receipt_reference && !inv.receipt_rejection_reason) {
        return null;
    }

    return (
        <div
            className={cn(
                'rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs',
                className,
            )}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold uppercase tracking-wide text-slate-600">
                    Uploaded Payment Proof
                </span>
                <InvoiceStatusBadge inv={inv} />
            </div>

            {inv.receipt_status === 'rejected' && inv.receipt_rejection_reason ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-900">
                    <strong>Rejection reason:</strong>{' '}
                    {inv.receipt_rejection_reason}
                </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-slate-700">
                <div>
                    <span className="text-slate-400 block">Bank / Channel</span>
                    <strong className="text-slate-900">
                        {formatPaymentChannelLabel(inv.receipt_channel)}
                    </strong>
                </div>
                <div>
                    <span className="text-slate-400 block">
                        Transaction / FT Reference
                    </span>
                    <strong className="font-mono text-slate-900">
                        {inv.receipt_reference || '—'}
                    </strong>
                </div>
                {inv.receipt_amount != null ? (
                    <div>
                        <span className="text-slate-400 block">
                            Transferred Amount
                        </span>
                        <strong className="text-slate-900">
                            {inv.currency}{' '}
                            {Number(inv.receipt_amount).toLocaleString()}
                        </strong>
                    </div>
                ) : null}
                {inv.receipt_paid_date ? (
                    <div>
                        <span className="text-slate-400 block">
                            Transfer Date
                        </span>
                        <strong className="text-slate-900">
                            {formatAdminDate(inv.receipt_paid_date)}
                        </strong>
                    </div>
                ) : null}
                {inv.receipt_submitted_at ? (
                    <div>
                        <span className="text-slate-400 block">Submitted</span>
                        <span className="text-slate-700">
                            {formatAdminDateTime(inv.receipt_submitted_at)}
                            {inv.receipt_submitted_by
                                ? ` · ${inv.receipt_submitted_by}`
                                : ''}
                        </span>
                    </div>
                ) : null}
                {inv.receipt_notes ? (
                    <div className="sm:col-span-2">
                        <span className="text-slate-400 block">Hotel Note</span>
                        <span className="text-slate-800">{inv.receipt_notes}</span>
                    </div>
                ) : null}
            </div>

            {safeUrl ? (
                <div className="space-y-2 pt-1">
                    {isPdfReceiptUrl(safeUrl) ? (
                        <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 font-semibold text-teal-800 hover:bg-teal-50"
                        >
                            <FileText className="w-4 h-4" />
                            Open PDF Receipt
                            <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                    ) : (
                        <div className="space-y-1.5">
                            <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block overflow-hidden rounded-lg border border-slate-200 bg-white"
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={safeUrl}
                                    alt={`Receipt ${inv.receipt_reference || inv.payment_reference}`}
                                    className="max-h-72 w-full object-contain bg-slate-100"
                                />
                            </a>
                            <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                            >
                                Open full-resolution receipt
                                <ExternalLink className="w-3 h-3" />
                            </a>
                        </div>
                    )}
                </div>
            ) : null}
        </div>
    );
}
