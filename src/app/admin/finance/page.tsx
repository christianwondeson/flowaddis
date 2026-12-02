'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { adminInventoryFetch } from '@/lib/admin-inventory-api';
import {
    AdminDataTable,
    ADMIN_PAGE_SIZE,
    type AdminColumn,
} from '@/components/ui/admin-data-table';
import { EmptyValue } from '@/components/ui/admin-loader';
import { Preloader } from '@/components/ui/preloader';
import { formatAdminDate, formatAdminDateTime } from '@/lib/admin-date-format';
import {
    AlertCircle,
    Wallet,
    Download,
    FileText,
    Building2,
    Receipt,
    RefreshCw,
    ExternalLink,
    Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
    AdminFinanceFilters,
    type FinanceStatusFilter,
} from '@/components/admin/admin-finance-filters';
import {
    type CommissionInvoiceRecord,
    type VendorPaymentDetails,
    PAYMENT_CHANNEL_OPTIONS,
    InvoiceReceiptDetailsCard,
    InvoiceStatusBadge,
} from '@/components/admin/invoice-receipt-preview';
import { getBillingMonthOptions } from '@/lib/billing-period';

type CommissionInvoice = CommissionInvoiceRecord;

type AccruedByHotelRow = {
    hotel_id: string;
    hotel_name: string;
    booking_count: number;
    commission_amount: number;
    currency: string;
    commission_percent: number;
};

type Overview = {
    outstanding_total: number;
    uninvoiced_commission: number;
    total_portfolio_owed?: number;
    paid_this_month: number;
    currency: string;
    unpaid_invoice_count: number;
    receipts_pending_review?: number;
    hotels_with_unpaid: number;
    hotels_with_uninvoiced?: number;
    outstanding_invoices: CommissionInvoice[];
    accrued_by_hotel?: AccruedByHotelRow[];
    vendor_payment_details?: VendorPaymentDetails;
    as_of?: string;
};

function formatPeriod(start?: string | null, end?: string | null) {
    if (!start || !end) return '—';
    return `${formatAdminDate(start)} – ${formatAdminDate(end)}`;
}

export default function AdminFinancePage() {
    const searchParams = useSearchParams();
    const monthOptions = useMemo(() => getBillingMonthOptions(new Date(), 6), []);
    const [selectedMonthKey, setSelectedMonthKey] = useState(() => {
        const day = new Date().getDate();
        if (day <= 7 && monthOptions[1]) return monthOptions[1].key;
        return monthOptions[0]?.key ?? '';
    });
    const selectedMonth = useMemo(
        () =>
            monthOptions.find((m) => m.key === selectedMonthKey) ??
            monthOptions[0],
        [monthOptions, selectedMonthKey],
    );
    const [overview, setOverview] = useState<Overview | null>(null);
    const [invoices, setInvoices] = useState<CommissionInvoice[]>([]);
    const [status, setStatus] = useState<FinanceStatusFilter>('all');
    const [year, setYear] = useState<number | 'all'>('all');
    const [hotelId, setHotelId] = useState(searchParams.get('hotelId') || '');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [generatingHotelId, setGeneratingHotelId] = useState<string | null>(
        null,
    );
    const [error, setError] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const [reviewInvoice, setReviewInvoice] = useState<CommissionInvoice | null>(
        null,
    );
    const [confirmRef, setConfirmRef] = useState('');
    const [confirmChannel, setConfirmChannel] = useState('cbe_transfer');
    const [confirmNotes, setConfirmNotes] = useState('');
    const [rejectReason, setRejectReason] = useState('');
    const [reviewingAction, setReviewingAction] = useState<
        'confirm' | 'reject' | null
    >(null);

    const openReviewModal = (inv: CommissionInvoice) => {
        setReviewInvoice(inv);
        setConfirmRef(
            inv.receipt_reference || inv.provider_transaction_id || '',
        );
        setConfirmChannel(
            inv.receipt_channel || inv.payment_channel || 'cbe_transfer',
        );
        setConfirmNotes('');
        setRejectReason('');
    };

    const confirmInvoicePayment = async () => {
        if (!reviewInvoice) return;
        setReviewingAction('confirm');
        try {
            await adminInventoryFetch(
                `billing/commission/invoices/${reviewInvoice.id}/confirm`,
                {
                    method: 'POST',
                    body: JSON.stringify({
                        transaction_reference: confirmRef.trim() || undefined,
                        payment_channel: confirmChannel || undefined,
                        notes: confirmNotes.trim() || undefined,
                    }),
                },
            );
            toast.success(
                `Invoice #${reviewInvoice.payment_reference} marked Paid.`,
            );
            setReviewInvoice(null);
            void load();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setReviewingAction(null);
        }
    };

    const rejectInvoiceReceipt = async () => {
        if (!reviewInvoice) return;
        const reason = rejectReason.trim();
        if (reason.length < 3) {
            toast.error('Enter a clear rejection reason for the hotel.');
            return;
        }
        setReviewingAction('reject');
        try {
            await adminInventoryFetch(
                `billing/commission/invoices/${reviewInvoice.id}/reject-receipt`,
                {
                    method: 'POST',
                    body: JSON.stringify({ reason }),
                },
            );
            toast.info(
                `Receipt rejected for #${reviewInvoice.payment_reference}. Hotel can re-upload.`,
            );
            setReviewInvoice(null);
            void load();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setReviewingAction(null);
        }
    };

    useEffect(() => {
        const hid = searchParams.get('hotelId');
        if (hid) setHotelId(hid);
    }, [searchParams]);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const qs = new URLSearchParams({ limit: '100' });
            if (status === 'pending' || status === 'paid' || status === 'submitted') {
                qs.set('status', status);
            } else if (status === 'overdue') {
                qs.set('status', 'pending');
            }
            if (year !== 'all') qs.set('year', String(year));
            if (hotelId) qs.set('hotelId', hotelId);
            if (from) qs.set('from', from);
            if (to) qs.set('to', to);

            const [ov, inv] = await Promise.all([
                adminInventoryFetch<Overview>(
                    'billing/commission/overview',
                    undefined,
                    'Loading finance…',
                ),
                adminInventoryFetch<{ items: CommissionInvoice[] }>(
                    `billing/commission/invoices?${qs.toString()}`,
                    undefined,
                    'Loading invoices…',
                ),
            ]);
            setOverview(ov);
            setInvoices(inv.items || []);
            setPage(1);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setLoading(false);
        }
    }, [status, year, hotelId, from, to]);

    useEffect(() => {
        void load();
    }, [load]);

    // Client-side filtering for search query and overdue condition
    const filteredInvoices = useMemo(() => {
        let list = invoices;
        const now = new Date();

        if (status === 'overdue') {
            list = list.filter(
                (i) => i.status !== 'paid' && i.due_by && new Date(i.due_by) < now,
            );
        } else if (status === 'submitted') {
            list = list.filter(
                (i) => i.status !== 'paid' && i.receipt_status === 'submitted',
            );
        } else if (status === 'pending') {
            list = list.filter((i) => i.status !== 'paid');
        } else if (status === 'paid') {
            list = list.filter((i) => i.status === 'paid');
        }

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            list = list.filter(
                (i) =>
                    (i.payment_reference && i.payment_reference.toLowerCase().includes(q)) ||
                    (i.receipt_reference && i.receipt_reference.toLowerCase().includes(q)) ||
                    (i.hotel_name && i.hotel_name.toLowerCase().includes(q)) ||
                    (i.id && i.id.toLowerCase().includes(q)),
            );
        }
        return list;
    }, [invoices, status, searchQuery]);

    const filteredTotalAmount = useMemo(() => {
        return filteredInvoices.reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
    }, [filteredInvoices]);

    const exportCsv = () => {
        if (filteredInvoices.length === 0) return;
        const headers = [
            'Invoice ID',
            'Hotel ID',
            'Hotel Name',
            'Payment Reference',
            'Status',
            'Amount',
            'Currency',
            'Period Start',
            'Period End',
            'Due Date',
            'Payment Date',
            'Created At',
        ];
        const rows = filteredInvoices.map((inv) => [
            `"${inv.id}"`,
            `"${inv.hotel_id}"`,
            `"${inv.hotel_name || ''}"`,
            `"${inv.payment_reference}"`,
            `"${inv.status}"`,
            inv.amount,
            `"${inv.currency}"`,
            `"${inv.period_start || ''}"`,
            `"${inv.period_end || ''}"`,
            `"${inv.due_by || ''}"`,
            `"${inv.paid_at || ''}"`,
            `"${inv.created_at}"`,
        ]);
        const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute(
            'download',
            `Commission_Invoices_${new Date().toISOString().slice(0, 10)}.csv`,
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (loading && !overview) {
        return (
            <div className="py-24 flex items-center justify-center">
                <Preloader label="Loading portfolio finance & commission invoices…" />
            </div>
        );
    }

    const outstanding = overview?.outstanding_invoices || [];

    const historyColumns: AdminColumn<CommissionInvoice>[] = [
        {
            id: 'doc',
            header: 'Document',
            cell: () => (
                <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-teal-700 shrink-0" />
                    <div>
                        <span className="font-bold text-slate-800 text-sm">Commission</span>
                        <p className="text-[11px] text-slate-400">Monthly billing</p>
                    </div>
                </div>
            ),
        },
        {
            id: 'hotel',
            header: 'Hotel & Reference',
            cell: (r) => (
                <div>
                    <p className="font-extrabold text-brand-dark flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        {r.hotel_name || 'Hotel Partner'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 tracking-wider">
                        {r.payment_reference}
                    </p>
                </div>
            ),
        },
        {
            id: 'date',
            header: 'Date Issued',
            cell: (r) => (
                <span className="text-sm text-slate-700">
                    {formatAdminDate(r.created_at)}
                </span>
            ),
        },
        {
            id: 'period',
            header: 'Stay Period',
            cell: (r) => (
                <span className="text-sm text-slate-600 font-medium">
                    {formatPeriod(r.period_start, r.period_end)}
                </span>
            ),
        },
        {
            id: 'paid',
            header: 'Payment Date',
            cell: (r) =>
                r.paid_at ? (
                    <span className="text-sm text-emerald-700 font-semibold">
                        {formatAdminDate(r.paid_at)}
                    </span>
                ) : (
                    <EmptyValue />
                ),
        },
        {
            id: 'status',
            header: 'Status',
            cell: (r) => <InvoiceStatusBadge inv={r} />,
        },
        {
            id: 'amount',
            header: 'Commission Amount',
            align: 'right',
            cell: (r) => (
                <div className="text-right">
                    <span className="font-extrabold text-brand-dark text-sm sm:text-base">
                        {r.currency} {Number(r.amount).toLocaleString()}
                    </span>
                    {r.booking_count != null ? (
                        <p className="text-[11px] text-slate-400">
                            {r.booking_count} reservation{r.booking_count === 1 ? '' : 's'}
                        </p>
                    ) : null}
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            cell: (r) => (
                <div className="inline-flex items-center gap-2">
                    {r.status !== 'paid' ? (
                        <button
                            type="button"
                            onClick={() => openReviewModal(r)}
                            className={cn(
                                'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors',
                                r.receipt_status === 'submitted'
                                    ? 'bg-sky-600 text-white hover:bg-sky-700'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100',
                            )}
                        >
                            <Receipt className="w-3 h-3" />
                            {r.receipt_status === 'submitted'
                                ? 'Review Receipt'
                                : 'Confirm Payment'}
                        </button>
                    ) : r.receipt_url ? (
                        <button
                            type="button"
                            onClick={() => openReviewModal(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                        >
                            <Receipt className="w-3 h-3" />
                            Receipt
                        </button>
                    ) : null}
                    <Link
                        href={`/admin/statement?hotelId=${r.hotel_id}&from=${r.period_start?.slice(0, 10) || ''}&to=${r.period_end?.slice(0, 10) || ''}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 transition-colors"
                    >
                        Statement
                        <ExternalLink className="w-3 h-3" />
                    </Link>
                </div>
            ),
        },
    ];

    const generateMonthlyInvoices = async (targetHotelId?: string) => {
        if (!selectedMonth) return;
        if (targetHotelId) setGeneratingHotelId(targetHotelId);
        else setGenerating(true);
        try {
            const qs = new URLSearchParams({
                from: selectedMonth.from,
                to: selectedMonth.to,
            });
            if (targetHotelId) qs.set('hotelId', targetHotelId);
            const res = await adminInventoryFetch<{
                generated_count: number;
                already_invoiced_count?: number;
                skipped_count: number;
                total_amount: number;
                currency: string;
            }>(`billing/commission/generate?${qs.toString()}`, {
                method: 'POST',
            });
            if (res.generated_count > 0) {
                toast.success(
                    `Generated ${res.generated_count} commission invoice${res.generated_count === 1 ? '' : 's'} (${res.currency} ${Number(res.total_amount).toLocaleString()}) for ${selectedMonth.label}.`,
                );
            } else if ((res.already_invoiced_count ?? 0) > 0) {
                toast.info(
                    `All ${res.already_invoiced_count} hotel${res.already_invoiced_count === 1 ? '' : 's'} already invoiced for ${selectedMonth.label}.`,
                );
            } else {
                toast.info(
                    `No uninvoiced billable stays found for ${selectedMonth.label}${res.skipped_count ? ` (${res.skipped_count} hotel${res.skipped_count === 1 ? '' : 's'} had no uninvoiced stays due)` : ''}.`,
                );
            }
            void load();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setGenerating(false);
            setGeneratingHotelId(null);
        }
    };

    return (
        <div className="space-y-8 w-full">
            {/* Header with Title & Action Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-extrabold text-brand-dark flex items-center gap-2">
                        <Wallet className="w-7 h-7 text-teal-700" />
                        Billing & Invoices
                    </h1>
                    <p className="text-sm text-slate-600 mt-1 max-w-3xl">
                        Super Admin portfolio overview — manage commission invoices, payment reconciliation,
                        and itemized booking statements across all partner hotels.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <select
                        aria-label="Invoice billing month"
                        value={selectedMonthKey}
                        onChange={(e) => setSelectedMonthKey(e.target.value)}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
                    >
                        {monthOptions.map((m) => (
                            <option key={m.key} value={m.key}>
                                {m.label}
                            </option>
                        ))}
                    </select>
                    <Button
                        type="button"
                        size="sm"
                        disabled={generating}
                        onClick={() => void generateMonthlyInvoices(hotelId || undefined)}
                        className="gap-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white font-bold"
                    >
                        {generating ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <FileText className="w-4 h-4" />
                        )}
                        {generating ? 'Generating…' : 'Generate Monthly Invoices'}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={exportCsv}
                        disabled={filteredInvoices.length === 0}
                        className="gap-2 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50 font-bold"
                    >
                        <Download className="w-4 h-4" />
                        Export CSV
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void load()}
                        className="gap-2 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50 font-bold"
                    >
                        <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
                        Refresh
                    </Button>
                </div>
            </div>

            {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                    <span>{error}</span>
                </div>
            ) : null}

            {/* Interactive Overview KPI Cards */}
            {overview ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <button
                        type="button"
                        onClick={() => setStatus((prev) => (prev === 'pending' ? 'all' : 'pending'))}
                        className={cn(
                            'text-left rounded-2xl border p-5 transition-all cursor-pointer shadow-sm hover:shadow-md',
                            status === 'pending'
                                ? 'border-amber-400 bg-amber-50/90 ring-2 ring-amber-400/40'
                                : 'border-amber-200 bg-amber-50/50 hover:bg-amber-50',
                        )}
                    >
                        <div className="flex items-center justify-between">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                                Pending Invoices
                            </p>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                                Click to filter
                            </span>
                        </div>
                        <p className="text-2xl font-black text-amber-950 mt-2">
                            {overview.currency}{' '}
                            {Number(overview.outstanding_total).toLocaleString()}
                        </p>
                        <p className="text-xs text-amber-800 font-semibold mt-1">
                            {overview.unpaid_invoice_count} unpaid invoice
                            {overview.unpaid_invoice_count === 1 ? '' : 's'} across{' '}
                            {overview.hotels_with_unpaid} hotel
                            {overview.hotels_with_unpaid === 1 ? '' : 's'}
                            {(overview.receipts_pending_review ?? 0) > 0
                                ? ` · ${overview.receipts_pending_review} receipt${overview.receipts_pending_review === 1 ? '' : 's'} to verify`
                                : ''}
                        </p>
                    </button>

                    <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-5 shadow-sm">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                            Accrued Uninvoiced Commission
                        </p>
                        <p className="text-2xl font-black text-brand-dark mt-2">
                            {overview.currency}{' '}
                            {Number(overview.uninvoiced_commission).toLocaleString()}
                        </p>
                        <p className="text-xs text-teal-800 mt-1">
                            {overview.hotels_with_uninvoiced ??
                                (overview.accrued_by_hotel?.length || 0)}{' '}
                            hotel
                            {(overview.hotels_with_uninvoiced ??
                                (overview.accrued_by_hotel?.length || 0)) === 1
                                ? ''
                                : 's'}{' '}
                            due through {overview.as_of || 'today'}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Total Portfolio Owed
                        </p>
                        <p className="text-2xl font-black text-slate-900 mt-2">
                            {overview.currency}{' '}
                            {Number(
                                overview.total_portfolio_owed ??
                                    Number(overview.outstanding_total || 0) +
                                        Number(overview.uninvoiced_commission || 0),
                            ).toLocaleString()}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                            Issued unpaid invoices + accrued uninvoiced stays
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setStatus((prev) => (prev === 'paid' ? 'all' : 'paid'))}
                        className={cn(
                            'text-left rounded-2xl border p-5 transition-all cursor-pointer shadow-sm hover:shadow-md',
                            status === 'paid'
                                ? 'border-emerald-400 bg-emerald-50/90 ring-2 ring-emerald-400/40'
                                : 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50',
                        )}
                    >
                        <div className="flex items-center justify-between">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                                Paid This Month
                            </p>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                                Click to filter
                            </span>
                        </div>
                        <p className="text-2xl font-black text-emerald-950 mt-2">
                            {overview.currency}{' '}
                            {Number(overview.paid_this_month).toLocaleString()}
                        </p>
                        <p className="text-xs text-emerald-700 font-semibold mt-1">
                            Successfully collected and reconciled commissions
                        </p>
                    </button>
                </div>
            ) : null}

            {/* Accrued Pay-at-Property Commission Due by Hotel (Not Yet Invoiced) */}
            {overview?.accrued_by_hotel && overview.accrued_by_hotel.length > 0 && (
                <section className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-teal-800 flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-teal-700" />
                            Accrued Commission Due by Hotel — Not Yet Invoiced (
                            {overview.accrued_by_hotel.length})
                        </h2>
                        <span className="text-xs text-slate-500">
                            Based on confirmed / stayed pay-at-property bookings through{' '}
                            {overview.as_of || 'today'}
                        </span>
                    </div>
                    <div className="rounded-2xl border border-teal-200 bg-white overflow-x-auto shadow-sm">
                        <table className="w-full text-sm min-w-[680px]">
                            <thead>
                                <tr className="border-b border-slate-100 text-left text-xs font-bold uppercase tracking-wide text-slate-500">
                                    <th className="p-3.5">Hotel</th>
                                    <th className="p-3.5">Eligible Bookings</th>
                                    <th className="p-3.5">Commission Rate</th>
                                    <th className="p-3.5 text-right">Accrued Owed</th>
                                    <th className="p-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {overview.accrued_by_hotel.map((row) => {
                                    const rowGenerating =
                                        generatingHotelId === row.hotel_id;
                                    const currentOpt = monthOptions[0];
                                    const statementFrom =
                                        selectedMonth?.from &&
                                        currentOpt?.from &&
                                        selectedMonth.from < currentOpt.from
                                            ? selectedMonth.from
                                            : currentOpt?.from || '';
                                    return (
                                        <tr
                                            key={row.hotel_id}
                                            className="hover:bg-teal-50/20"
                                        >
                                            <td className="p-3.5 font-bold text-slate-900">
                                                {row.hotel_name}
                                            </td>
                                            <td className="p-3.5 text-slate-600">
                                                {row.booking_count} booking
                                                {row.booking_count === 1 ? '' : 's'}
                                            </td>
                                            <td className="p-3.5 text-slate-600">
                                                {row.commission_percent}%
                                            </td>
                                            <td className="p-3.5 text-right font-extrabold text-brand-dark">
                                                {row.currency}{' '}
                                                {Number(
                                                    row.commission_amount,
                                                ).toLocaleString()}
                                            </td>
                                            <td className="p-3.5 text-right">
                                                <div className="inline-flex items-center gap-2">
                                                    <Link
                                                        href={`/admin/statement?hotelId=${row.hotel_id}&from=${statementFrom}&to=${currentOpt?.to || ''}`}
                                                        className="px-2.5 py-1 rounded-lg text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100"
                                                    >
                                                        Statement
                                                    </Link>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={
                                                            generating || rowGenerating
                                                        }
                                                        onClick={() =>
                                                            void generateMonthlyInvoices(
                                                                row.hotel_id,
                                                            )
                                                        }
                                                        className="h-7 px-2.5 rounded-lg text-xs font-bold"
                                                    >
                                                        {rowGenerating
                                                            ? 'Generating…'
                                                            : `Invoice (${selectedMonth?.key || 'Month'})`}
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* Outstanding Alert Section if any */}
            {outstanding.length > 0 && (
                <section className="space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-amber-800 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-600" />
                            Outstanding Balances Requiring Action ({outstanding.length})
                        </h2>
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-white overflow-hidden shadow-sm">
                        <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                            {outstanding.map((inv) => (
                                <li
                                    key={inv.id}
                                    className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm hover:bg-amber-50/30 transition-colors"
                                >
                                    <div className="flex items-start gap-3 min-w-0">
                                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="font-extrabold text-slate-900">
                                                Commission · {inv.hotel_name || 'Hotel Partner'}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                Period: {formatPeriod(inv.period_start, inv.period_end)} ·{' '}
                                                Issued: {formatAdminDateTime(inv.created_at)}
                                            </p>
                                            <p className="text-xs font-mono text-slate-400">
                                                Ref: {inv.payment_reference}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 shrink-0 sm:text-right">
                                        <div>
                                            <p className="font-black text-brand-dark text-base">
                                                {inv.currency}{' '}
                                                {Number(inv.amount).toLocaleString()}
                                            </p>
                                            <div className="mt-0.5 flex sm:justify-end">
                                                <InvoiceStatusBadge inv={inv} />
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => openReviewModal(inv)}
                                            className={cn(
                                                'px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap',
                                                inv.receipt_status === 'submitted'
                                                    ? 'bg-sky-600 text-white hover:bg-sky-700'
                                                    : 'bg-amber-100 text-amber-900 hover:bg-amber-200',
                                            )}
                                        >
                                            {inv.receipt_status === 'submitted'
                                                ? 'Verify Receipt'
                                                : 'Confirm Paid'}
                                        </button>
                                        <Link
                                            href={`/admin/statement?hotelId=${inv.hotel_id}&from=${inv.period_start?.slice(0, 10) || ''}&to=${inv.period_end?.slice(0, 10) || ''}`}
                                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 transition-colors whitespace-nowrap"
                                        >
                                            View Statement
                                        </Link>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>
            )}

            {/* Filterable Invoice History Table Section */}
            <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-brand-dark">
                        Invoice History & Statement Records
                    </h2>
                    <div className="text-xs font-semibold text-slate-500">
                        Showing {filteredInvoices.length} matching invoices · Total:{' '}
                        <span className="font-bold text-brand-dark">
                            {overview?.currency || 'ETB'} {filteredTotalAmount.toLocaleString()}
                        </span>
                    </div>
                </div>

                <AdminFinanceFilters
                    status={status}
                    onStatusChange={setStatus}
                    year={year}
                    onYearChange={setYear}
                    from={from}
                    to={to}
                    onPeriodChange={(nextFrom, nextTo) => {
                        setFrom(nextFrom);
                        setTo(nextTo);
                    }}
                    hotelId={hotelId}
                    onHotelIdChange={setHotelId}
                    showHotelFilter
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                />

                <AdminDataTable
                    columns={historyColumns}
                    rows={filteredInvoices}
                    rowKey={(r) => r.id}
                    loading={loading}
                    emptyLabel={
                        searchQuery || status !== 'all' || year !== 'all' || from || hotelId
                            ? "No commission invoices match your filter criteria."
                            : "No commission invoices generated yet."
                    }
                    page={page}
                    pageSize={ADMIN_PAGE_SIZE}
                    total={filteredInvoices.length}
                    onPageChange={setPage}
                    columnPrefsKey="super-admin-finance"
                    minTableWidth={1050}
                />
            </section>

            {/* Verify Receipt / Confirm Payment Modal */}
            <Modal
                isOpen={Boolean(reviewInvoice)}
                onClose={() => setReviewInvoice(null)}
                title={`Commission Payment · #${reviewInvoice?.payment_reference || ''}`}
            >
                {reviewInvoice ? (
                    <div className="space-y-5 text-sm">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            <div>
                                <span className="text-slate-400 block">Hotel</span>
                                <strong className="text-slate-900">
                                    {reviewInvoice.hotel_name || 'Hotel Partner'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block">
                                    Period
                                </span>
                                <strong className="text-slate-900">
                                    {formatPeriod(
                                        reviewInvoice.period_start,
                                        reviewInvoice.period_end,
                                    )}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block">
                                    Invoice Ref
                                </span>
                                <strong className="font-mono text-slate-900">
                                    {reviewInvoice.payment_reference}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block">
                                    Amount Due
                                </span>
                                <strong className="text-brand-dark text-sm">
                                    {reviewInvoice.currency}{' '}
                                    {Number(
                                        reviewInvoice.amount,
                                    ).toLocaleString()}
                                </strong>
                            </div>
                        </div>

                        <InvoiceReceiptDetailsCard inv={reviewInvoice} />

                        {reviewInvoice.status !== 'paid' ? (
                            <>
                                <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
                                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-teal-900">
                                        Confirm Bank Settlement &amp; Mark Paid
                                    </h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <Label htmlFor="admin-confirm-channel">
                                                Payment Channel
                                            </Label>
                                            <select
                                                id="admin-confirm-channel"
                                                value={confirmChannel}
                                                onChange={(e) =>
                                                    setConfirmChannel(
                                                        e.target.value,
                                                    )
                                                }
                                                className="mt-1 w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800"
                                                disabled={Boolean(
                                                    reviewingAction,
                                                )}
                                            >
                                                {PAYMENT_CHANNEL_OPTIONS.map(
                                                    (opt) => (
                                                        <option
                                                            key={opt.value}
                                                            value={opt.value}
                                                        >
                                                            {opt.label}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                        </div>
                                        <div>
                                            <Label htmlFor="admin-confirm-ref">
                                                Verified Bank Transaction / FT Ref
                                            </Label>
                                            <Input
                                                id="admin-confirm-ref"
                                                placeholder="FT26336ABCDE"
                                                value={confirmRef}
                                                onChange={(e) =>
                                                    setConfirmRef(
                                                        e.target.value,
                                                    )
                                                }
                                                className="mt-1 h-10 rounded-xl bg-white font-mono"
                                                disabled={Boolean(
                                                    reviewingAction,
                                                )}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <Label htmlFor="admin-confirm-notes">
                                            Verification Note (optional)
                                        </Label>
                                        <Input
                                            id="admin-confirm-notes"
                                            placeholder="Verified in CBE merchant statement"
                                            value={confirmNotes}
                                            onChange={(e) =>
                                                setConfirmNotes(e.target.value)
                                            }
                                            className="mt-1 h-10 rounded-xl bg-white"
                                            disabled={Boolean(reviewingAction)}
                                        />
                                    </div>
                                    <div className="flex justify-end">
                                        <Button
                                            type="button"
                                            className="rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold"
                                            disabled={Boolean(reviewingAction)}
                                            onClick={() =>
                                                void confirmInvoicePayment()
                                            }
                                        >
                                            {reviewingAction === 'confirm' ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                                    Confirming…
                                                </>
                                            ) : (
                                                'Confirm Payment & Mark Paid'
                                            )}
                                        </Button>
                                    </div>
                                </div>

                                {reviewInvoice.receipt_status === 'submitted' ? (
                                    <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 space-y-3">
                                        <h3 className="text-xs font-extrabold uppercase tracking-wide text-rose-900">
                                            Reject Receipt (Ask Hotel to Re-upload)
                                        </h3>
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <Input
                                                placeholder="Reason (e.g. transaction ref not found or illegible slip)"
                                                value={rejectReason}
                                                onChange={(e) =>
                                                    setRejectReason(
                                                        e.target.value,
                                                    )
                                                }
                                                className="h-10 rounded-xl bg-white flex-1"
                                                disabled={Boolean(
                                                    reviewingAction,
                                                )}
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                className="rounded-xl h-10 border-rose-300 text-rose-700 hover:bg-rose-100 shrink-0"
                                                disabled={Boolean(
                                                    reviewingAction,
                                                )}
                                                onClick={() =>
                                                    void rejectInvoiceReceipt()
                                                }
                                            >
                                                {reviewingAction === 'reject'
                                                    ? 'Rejecting…'
                                                    : 'Reject Receipt'}
                                            </Button>
                                        </div>
                                    </div>
                                ) : null}
                            </>
                        ) : null}

                        <div className="flex justify-end border-t border-slate-100 pt-3">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="rounded-xl"
                                onClick={() => setReviewInvoice(null)}
                            >
                                Close
                            </Button>
                        </div>
                    </div>
                ) : null}
            </Modal>
        </div>
    );
}
