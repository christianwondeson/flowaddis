'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { auth } from '@/lib/firebase';
import { hotelAdminFetch } from '@/lib/hotel-admin-api';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ADMIN_MIN_DATE } from '@/lib/admin-period-utils';
import { AdminLoader } from '@/components/ui/admin-loader';
import {
    AdminDataTable,
    ADMIN_PAGE_SIZE,
    type AdminColumn,
} from '@/components/ui/admin-data-table';
import { toast } from 'sonner';
import {
    Copy,
    ExternalLink,
    FileText,
    Loader2,
    Printer,
    Smartphone,
    Upload,
} from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { formatAdminDate } from '@/lib/admin-date-format';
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
    isPdfReceiptUrl,
} from '@/components/admin/invoice-receipt-preview';
import {
    formatCommissionRateLabel,
    getBillingMonthOptions,
    type HotelAccruedSummary,
} from '@/lib/billing-period';

type CommissionInvoice = CommissionInvoiceRecord;

type CommissionOutstanding = {
    has_unpaid: boolean;
    invoice: CommissionInvoice | null;
    pending_invoices?: CommissionInvoice[];
    pending_invoices_total?: number;
    accrued?: HotelAccruedSummary;
    total_owed?: number;
    effective_commission_percent?: number;
};

type PayoutProfile = {
    bank_name?: string | null;
    account_number?: string | null;
    account_name?: string | null;
    cbe_account?: string | null;
    preferred_rail?: string;
    commission_percent?: string | null;
} | null;

type Overview = {
    commission: CommissionOutstanding;
    payout_profile: PayoutProfile;
    vendor_payment_details?: VendorPaymentDetails;
};

function formatPeriod(start?: string | null, end?: string | null) {
    if (!start || !end) return '—';
    return `${formatAdminDate(start)} – ${formatAdminDate(end)}`;
}

function statementHref(
    hotelId: string,
    periodStart?: string | null,
    periodEnd?: string | null,
) {
    const qs = new URLSearchParams();
    if (periodStart) qs.set('from', periodStart.slice(0, 10));
    if (periodEnd) qs.set('to', periodEnd.slice(0, 10));
    const q = qs.toString();
    return `/admin/hotel/${hotelId}/statement${q ? `?${q}` : ''}`;
}

function copyRef(ref: string) {
    void navigator.clipboard.writeText(ref).then(
        () => toast.success('Invoice number copied'),
        () => toast.error('Could not copy'),
    );
}

export default function HotelBillingPage() {
    const params = useParams();
    const hotelId = String(params.hotelId || '');
    const [overview, setOverview] = useState<Overview | null>(null);
    const [invoices, setInvoices] = useState<CommissionInvoice[]>([]);
    const [pendingInvoices, setPendingInvoices] = useState<CommissionInvoice[]>(
        [],
    );
    const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
    const [paymentTab, setPaymentTab] = useState<'bank_transfer' | 'cbe_birr'>(
        'bank_transfer',
    );
    const [receiptChannel, setReceiptChannel] = useState<string>('cbe_transfer');
    const [receiptReference, setReceiptReference] = useState<string>('');
    const [receiptPaidDate, setReceiptPaidDate] = useState<string>(() =>
        new Date().toISOString().slice(0, 10),
    );
    const [receiptNotes, setReceiptNotes] = useState<string>('');
    const [receiptUrl, setReceiptUrl] = useState<string>('');
    const [receiptFileName, setReceiptFileName] = useState<string>('');
    const [uploadingReceipt, setUploadingReceipt] = useState<boolean>(false);
    const [submittingReceipt, setSubmittingReceipt] = useState<boolean>(false);
    const [cbeError, setCbeError] = useState<string | null>(null);
    const receiptFileInputRef = useRef<HTMLInputElement | null>(null);
    const paymentPanelRef = useRef<HTMLDivElement | null>(null);
    const lastSyncedInvoiceIdRef = useRef<string>('');
    const [status, setStatus] = useState<FinanceStatusFilter>('all');
    const [year, setYear] = useState<number | 'all'>(new Date().getFullYear());
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [generating, setGenerating] = useState(false);
    const [paying, setPaying] = useState(false);
    const [payMsisdn, setPayMsisdn] = useState('');
    const [pendingPayRef, setPendingPayRef] = useState<string | null>(null);
    const [savingPayout, setSavingPayout] = useState(false);
    const [payoutForm, setPayoutForm] = useState({
        account_name: '',
        cbe_account: '',
        bank_name: '',
        account_number: '',
    });
    const [bankInstructionsOpen, setBankInstructionsOpen] = useState(false);
    const [invoiceForPrint, setInvoiceForPrint] = useState<CommissionInvoice | null>(
        null,
    );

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

    const load = useCallback(async () => {
        if (!hotelId) return;
        setLoading(true);
        try {
            const qs = new URLSearchParams({ limit: '200' });
            if (status === 'pending' || status === 'paid') {
                qs.set('status', status);
            } else if (status === 'overdue' || status === 'submitted') {
                qs.set('status', 'pending');
            }
            if (year !== 'all') qs.set('year', String(year));
            if (from) qs.set('from', from);
            if (to) qs.set('to', to);

            const [ov, inv, pending] = await Promise.all([
                hotelAdminFetch<Overview>(`hotels/${hotelId}/billing`),
                hotelAdminFetch<{ items: CommissionInvoice[] }>(
                    `hotels/${hotelId}/billing/commission/invoices?${qs.toString()}`,
                ),
                hotelAdminFetch<{ items: CommissionInvoice[] }>(
                    `hotels/${hotelId}/billing/commission/invoices?status=pending&limit=50`,
                ),
            ]);
            setOverview(ov);
            const rawItems = inv.items || [];
            const now = new Date();
            setInvoices(
                status === 'overdue'
                    ? rawItems.filter(
                          (i) =>
                              i.status !== 'paid' &&
                              Boolean(i.due_by && new Date(i.due_by) < now),
                      )
                    : status === 'submitted'
                      ? rawItems.filter((i) => i.receipt_status === 'submitted')
                      : rawItems,
            );
            const pendingList = pending.items || [];
            setPendingInvoices(pendingList);
            setPage(1);
            setSelectedInvoiceId((prev) =>
                pendingList.some((i) => i.id === prev)
                    ? prev
                    : pendingList[0]?.id || '',
            );
            const profile = ov.payout_profile;
            if (profile) {
                setPayoutForm({
                    account_name: profile.account_name || '',
                    cbe_account: profile.cbe_account || '',
                    bank_name: profile.bank_name || '',
                    account_number: profile.account_number || '',
                });
            }
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setLoading(false);
        }
    }, [hotelId, status, year, from, to]);

    useEffect(() => {
        void load();
    }, [load]);

    const savePayout = async () => {
        setSavingPayout(true);
        try {
            await hotelAdminFetch(`hotels/${hotelId}/billing/payout-profile`, {
                method: 'PUT',
                body: JSON.stringify({
                    ...payoutForm,
                    preferred_rail: 'cbe',
                }),
            });
            toast.success('Payout profile saved.');
            void load();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setSavingPayout(false);
        }
    };

    const generateSelectedMonth = async () => {
        if (!selectedMonth) return;
        setGenerating(true);
        try {
            const res = await hotelAdminFetch<{
                generated?: boolean;
                already_exists?: boolean;
                message?: string;
            }>(
                `hotels/${hotelId}/billing/commission/generate?from=${encodeURIComponent(selectedMonth.from)}&to=${encodeURIComponent(selectedMonth.to)}`,
                { method: 'POST' },
            );
            if (res.already_exists) {
                toast.info(
                    res.message ||
                        `Commission invoice already exists for ${selectedMonth.label}.`,
                );
            } else if (res.generated === false) {
                toast.info(
                    res.message ||
                        `No uninvoiced pay-at-property bookings due for ${selectedMonth.label}.`,
                );
            } else {
                toast.success(
                    `Commission invoice generated for ${selectedMonth.label}.`,
                );
            }
            void load();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setGenerating(false);
        }
    };

    const selectedInvoice = useMemo(
        () =>
            pendingInvoices.find((i) => i.id === selectedInvoiceId) ??
            pendingInvoices[0] ??
            null,
        [pendingInvoices, selectedInvoiceId],
    );

    const applyInvoiceToForm = useCallback((inv: CommissionInvoice) => {
        lastSyncedInvoiceIdRef.current = inv.id;
        setReceiptChannel(inv.receipt_channel || 'cbe_transfer');
        setReceiptReference(inv.receipt_reference || '');
        setReceiptPaidDate(
            inv.receipt_paid_date || new Date().toISOString().slice(0, 10),
        );
        setReceiptNotes(inv.receipt_notes || '');
        setReceiptUrl(inv.receipt_url || '');
        setReceiptFileName('');
        setCbeError(null);
        setPendingPayRef(null);
    }, []);

    useEffect(() => {
        if (!selectedInvoice) {
            lastSyncedInvoiceIdRef.current = '';
            return;
        }
        if (lastSyncedInvoiceIdRef.current === selectedInvoice.id) return;
        applyInvoiceToForm(selectedInvoice);
    }, [selectedInvoice, applyInvoiceToForm]);

    const selectInvoiceForPayment = (inv: CommissionInvoice) => {
        setSelectedInvoiceId(inv.id);
        applyInvoiceToForm(inv);
        paymentPanelRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
        });
    };

    const handleReceiptFileChange = async (
        e: React.ChangeEvent<HTMLInputElement>,
    ) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingReceipt(true);
        try {
            const token = await auth?.currentUser?.getIdToken();
            if (!token) throw new Error('Not signed in');
            const fd = new FormData();
            fd.append('hotelId', hotelId);
            fd.append('files', file);
            const res = await fetch('/api/hotel-admin/upload', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: fd,
            });
            const data = (await res.json().catch(() => ({}))) as {
                files?: Array<{ url?: string; name?: string }>;
                error?: string;
            };
            if (!res.ok) {
                throw new Error(data.error || 'Receipt upload failed');
            }
            const uploaded = data.files?.[0];
            if (!uploaded?.url) {
                throw new Error('Upload succeeded but did not return a file URL');
            }
            setReceiptUrl(uploaded.url);
            setReceiptFileName(uploaded.name || file.name);
            toast.success('Receipt file uploaded — click Submit payment receipt to send for review.');
        } catch (err) {
            toast.error((err as Error).message);
        } finally {
            setUploadingReceipt(false);
            if (receiptFileInputRef.current) {
                receiptFileInputRef.current.value = '';
            }
        }
    };

    const submitReceipt = async () => {
        const invoice = selectedInvoice;
        if (!invoice?.id) {
            toast.error('Select an unpaid invoice first.');
            return;
        }
        const ref = receiptReference.trim();
        if (ref.length < 3) {
            toast.error('Enter the bank transaction / FT reference number.');
            return;
        }
        const url = receiptUrl.trim();
        if (!url) {
            toast.error('Upload your transfer receipt image or PDF first.');
            return;
        }
        setSubmittingReceipt(true);
        try {
            await hotelAdminFetch(
                `hotels/${hotelId}/billing/commission/invoices/${invoice.id}/receipt`,
                {
                    method: 'POST',
                    body: JSON.stringify({
                        payment_channel: receiptChannel,
                        transaction_reference: ref,
                        receipt_url: url,
                        paid_amount: Number(invoice.amount),
                        paid_date: receiptPaidDate || undefined,
                        notes: receiptNotes.trim() || undefined,
                    }),
                },
            );
            toast.success(
                `Receipt submitted for #${invoice.payment_reference}. BookAddis Finance will confirm shortly.`,
            );
            lastSyncedInvoiceIdRef.current = '';
            setReceiptReference('');
            setReceiptNotes('');
            setReceiptUrl('');
            setReceiptFileName('');
            void load();
        } catch (err) {
            toast.error((err as Error).message);
        } finally {
            setSubmittingReceipt(false);
        }
    };

    const paySelected = async () => {
        const invoice = selectedInvoice;
        if (!invoice?.id) {
            toast.error('Select an outstanding invoice to pay.');
            return;
        }
        const msisdn = payMsisdn.trim();
        if (!msisdn) {
            toast.error('Enter CBE Birr mobile number.');
            return;
        }
        setPaying(true);
        setCbeError(null);
        try {
            const res = await hotelAdminFetch<{ paymentReference: string }>(
                `hotels/${hotelId}/billing/commission/pay/cbe-birr`,
                {
                    method: 'POST',
                    body: JSON.stringify({
                        invoiceId: invoice.id,
                        customerMsisdn: msisdn,
                    }),
                },
            );
            setPendingPayRef(res.paymentReference);
            toast.message('Approve the CBE Birr prompt on your phone.');
        } catch (e) {
            const msg = (e as Error).message;
            setCbeError(msg);
            toast.error(msg);
        } finally {
            setPaying(false);
        }
    };

    useEffect(() => {
        if (!pendingPayRef || !hotelId) return;
        let cancelled = false;
        const id = window.setInterval(async () => {
            try {
                const st = await hotelAdminFetch<{ status: string }>(
                    `hotels/${hotelId}/billing/invoices/status?paymentReference=${encodeURIComponent(pendingPayRef)}`,
                );
                if (cancelled) return;
                if (st.status === 'paid') {
                    window.clearInterval(id);
                    setPendingPayRef(null);
                    toast.success('Commission invoice paid.');
                    void load();
                }
            } catch {
                /* poll */
            }
        }, 4000);
        return () => {
            cancelled = true;
            window.clearInterval(id);
        };
    }, [pendingPayRef, hotelId, load]);

    if (!overview && loading) {
        return (
            <div className="p-6 sm:p-8">
                <AdminLoader label="Loading finance…" />
            </div>
        );
    }

    if (!overview) {
        return null;
    }

    const vendorDetails = overview?.vendor_payment_details;
    const accrued = overview?.commission?.accrued;
    const pendingTotal =
        overview?.commission?.pending_invoices_total ??
        pendingInvoices.reduce((s, i) => s + Number(i.amount || 0), 0);
    const totalOwed =
        overview?.commission?.total_owed ??
        pendingTotal + Number(accrued?.amount || 0);
    const currency =
        accrued?.currency ||
        pendingInvoices[0]?.currency ||
        invoices[0]?.currency ||
        'ETB';
    const selectedAmountLabel = selectedInvoice
        ? `${selectedInvoice.currency} ${Number(selectedInvoice.amount).toLocaleString()}`
        : '';
    const currentMonthOption = monthOptions[0];

    const historyColumns: AdminColumn<CommissionInvoice>[] = [
        {
            id: 'doc',
            header: 'Document',
            cell: () => (
                <span className="font-semibold text-slate-800">Commission</span>
            ),
        },
        {
            id: 'number',
            header: 'Number',
            cell: (r) => (
                <button
                    type="button"
                    onClick={() => copyRef(r.payment_reference)}
                    className="inline-flex items-center gap-1 text-xs font-mono text-slate-600 hover:text-teal-800"
                    title="Copy invoice number"
                >
                    {r.payment_reference}
                    <Copy className="w-3 h-3 shrink-0" />
                </button>
            ),
        },
        {
            id: 'date',
            header: 'Date',
            cell: (r) => formatAdminDate(r.created_at),
        },
        {
            id: 'period',
            header: 'Period',
            cell: (r) => formatPeriod(r.period_start, r.period_end),
        },
        {
            id: 'paid',
            header: 'Payment date',
            cell: (r) =>
                r.paid_at ? formatAdminDate(r.paid_at) : '—',
        },
        {
            id: 'actions',
            header: 'Actions',
            cell: (r) => (
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setInvoiceForPrint(r)}
                        className="inline-flex items-center gap-0.5 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline"
                        title="View / Print PDF"
                    >
                        PDF ⤓
                    </button>
                    <span className="text-slate-300">|</span>
                    <Link
                        href={statementHref(hotelId, r.period_start, r.period_end)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                    >
                        <FileText className="w-3.5 h-3.5" />
                        View statement
                    </Link>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            cell: (r) => <InvoiceStatusBadge inv={r} />,
        },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            cell: (r) => (
                <span className="font-extrabold text-brand-dark">
                    {r.currency} {Number(r.amount).toLocaleString()}
                </span>
            ),
        },
    ];

    return (
        <div className="p-4 sm:p-6 lg:p-8 w-full mx-auto space-y-6 sm:space-y-8">
            <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-brand-dark tracking-tight">
                    Invoices
                </h1>
                <p className="text-sm text-slate-500 mt-1 max-w-2xl">
                    Your property&apos;s commission bills only. Pay outstanding
                    invoices here — Super Admin monitors the portfolio separately.
                </p>
            </div>

            <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-amber-800">
                            Outstanding & accrued balances
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Live pay-at-property commissions accrue through{' '}
                            {accrued?.as_of || 'today'} even before the monthly
                            invoice is issued.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            aria-label="Billing month to invoice"
                            value={selectedMonthKey}
                            onChange={(e) =>
                                setSelectedMonthKey(e.target.value)
                            }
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
                            variant="outline"
                            size="sm"
                            className="rounded-xl"
                            disabled={generating}
                            onClick={() => void generateSelectedMonth()}
                        >
                            {generating ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Generating…
                                </>
                            ) : (
                                'Generate invoice'
                            )}
                        </Button>
                    </div>
                </div>

                {overview ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                                Pending Invoices
                            </p>
                            <p className="text-xl font-black text-amber-950 mt-1">
                                {currency}{' '}
                                {Number(pendingTotal).toLocaleString()}
                            </p>
                            <p className="text-xs text-amber-800/80 mt-0.5">
                                {pendingInvoices.length} unpaid issued invoice
                                {pendingInvoices.length === 1 ? '' : 's'}
                            </p>
                        </div>

                        <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                                Accrued Uninvoiced Commission
                            </p>
                            <p className="text-xl font-black text-brand-dark mt-1">
                                {currency}{' '}
                                {Number(accrued?.amount || 0).toLocaleString()}
                            </p>
                            <p className="text-xs text-teal-800 mt-0.5">
                                {accrued?.booking_count || 0} booking
                                {(accrued?.booking_count || 0) === 1 ? '' : 's'}
                                {accrued && accrued.current_month_count > 0
                                    ? ` · ${currency} ${Number(accrued.current_month_amount).toLocaleString()} this month`
                                    : ''}{' '}
                                ·{' '}
                                <Link
                                    href={`/admin/hotel/${hotelId}/statement?from=${
                                        selectedMonth?.from &&
                                        currentMonthOption?.from &&
                                        selectedMonth.from < currentMonthOption.from
                                            ? selectedMonth.from
                                            : currentMonthOption?.from || ''
                                    }&to=${currentMonthOption?.to || ''}`}
                                    className="font-bold underline hover:text-teal-950"
                                >
                                    Statement
                                </Link>
                            </p>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Total Commission Owed
                            </p>
                            <p className="text-xl font-black text-slate-900 mt-1">
                                {currency} {Number(totalOwed).toLocaleString()}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Issued pending invoices + accrued uninvoiced
                                stays
                            </p>
                        </div>
                    </div>
                ) : null}

                <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
                    {pendingInvoices.length === 0 ? (
                        <p className="p-4 text-sm text-slate-500">
                            {(accrued?.amount || 0) > 0
                                ? `No issued unpaid commission invoices yet — ${currency} ${Number(accrued?.amount || 0).toLocaleString()} is accrued from uninvoiced stays and can be invoiced above.`
                                : 'No outstanding commission invoices.'}
                        </p>
                    ) : (
                        <table className="w-full text-sm min-w-[720px]">
                            <thead>
                                <tr className="border-b border-slate-100 text-left text-xs font-bold uppercase tracking-wide text-slate-500">
                                    <th className="p-3 w-10" />
                                    <th className="p-3">Document</th>
                                    <th className="p-3">Number</th>
                                    <th className="p-3">Date</th>
                                    <th className="p-3">Period</th>
                                    <th className="p-3">Actions</th>
                                    <th className="p-3">Status</th>
                                    <th className="p-3 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {pendingInvoices.map((inv) => {
                                    const isSelected =
                                        selectedInvoice?.id === inv.id;
                                    return (
                                        <tr
                                            key={inv.id}
                                            onClick={() =>
                                                selectInvoiceForPayment(inv)
                                            }
                                            className={cn(
                                                'align-middle transition-colors cursor-pointer hover:bg-slate-50/80',
                                                isSelected && 'bg-teal-50/40',
                                            )}
                                        >
                                            <td
                                                className="p-3"
                                                onClick={(e) =>
                                                    e.stopPropagation()
                                                }
                                            >
                                                <input
                                                    type="radio"
                                                    name="selected-commission-invoice"
                                                    checked={isSelected}
                                                    onChange={() =>
                                                        selectInvoiceForPayment(
                                                            inv,
                                                        )
                                                    }
                                                    className="border-slate-300 text-teal-700 focus:ring-teal-600"
                                                    aria-label={`Select invoice ${inv.payment_reference}`}
                                                />
                                            </td>
                                            <td className="p-3 font-semibold text-slate-800">
                                                Commission
                                            </td>
                                            <td className="p-3">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        copyRef(
                                                            inv.payment_reference,
                                                        );
                                                    }}
                                                    className="inline-flex items-center gap-1 text-xs font-mono text-slate-600 hover:text-teal-800"
                                                >
                                                    {inv.payment_reference}
                                                    <Copy className="w-3 h-3" />
                                                </button>
                                            </td>
                                            <td className="p-3 text-slate-700">
                                                {formatAdminDate(
                                                    inv.created_at,
                                                )}
                                            </td>
                                            <td className="p-3 text-slate-700">
                                                {formatPeriod(
                                                    inv.period_start,
                                                    inv.period_end,
                                                )}
                                            </td>
                                            <td className="p-3">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setInvoiceForPrint(
                                                                inv,
                                                            );
                                                        }}
                                                        className="inline-flex items-center gap-0.5 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline"
                                                        title="View / Print PDF"
                                                    >
                                                        PDF ⤓
                                                    </button>
                                                    <span className="text-slate-300">
                                                        |
                                                    </span>
                                                    <Link
                                                        href={statementHref(
                                                            hotelId,
                                                            inv.period_start,
                                                            inv.period_end,
                                                        )}
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                        className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                                                    >
                                                        <FileText className="w-3.5 h-3.5" />
                                                        View statement
                                                    </Link>
                                                    <span className="text-slate-300">
                                                        |
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setPaymentTab(
                                                                'bank_transfer',
                                                            );
                                                            selectInvoiceForPayment(
                                                                inv,
                                                            );
                                                        }}
                                                        className="inline-flex items-center gap-1 text-xs font-bold text-brand-primary hover:underline"
                                                    >
                                                        <Upload className="w-3.5 h-3.5" />
                                                        {inv.receipt_status ===
                                                        'submitted'
                                                            ? 'Update receipt'
                                                            : 'Upload receipt'}
                                                    </button>
                                                </div>
                                            </td>
                                            <td className="p-3">
                                                <InvoiceStatusBadge inv={inv} />
                                            </td>
                                            <td className="p-3 text-right font-extrabold text-brand-dark">
                                                {inv.currency}{' '}
                                                {Number(
                                                    inv.amount,
                                                ).toLocaleString()}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {pendingInvoices.length > 0 && selectedInvoice ? (
                    <div
                        ref={paymentPanelRef}
                        className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4"
                    >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-3">
                            <div>
                                <p className="text-sm font-extrabold text-brand-dark">
                                    Pay Invoice #{selectedInvoice.payment_reference}
                                </p>
                                <p className="text-xs text-slate-600 mt-0.5">
                                    Final billing price:{' '}
                                    <strong className="text-brand-dark">
                                        {selectedAmountLabel}
                                    </strong>{' '}
                                    · Transfer to BookAddis bank account and upload
                                    receipt, or push CBE Birr USSD.
                                </p>
                            </div>
                            <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 self-start">
                                <button
                                    type="button"
                                    onClick={() => setPaymentTab('bank_transfer')}
                                    className={cn(
                                        'px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5',
                                        paymentTab === 'bank_transfer'
                                            ? 'bg-teal-700 text-white'
                                            : 'text-slate-600 hover:text-slate-900',
                                    )}
                                >
                                    <Upload className="w-3.5 h-3.5" />
                                    Bank Transfer &amp; Receipt
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPaymentTab('cbe_birr')}
                                    className={cn(
                                        'px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5',
                                        paymentTab === 'cbe_birr'
                                            ? 'bg-teal-700 text-white'
                                            : 'text-slate-600 hover:text-slate-900',
                                    )}
                                >
                                    <Smartphone className="w-3.5 h-3.5" />
                                    CBE Birr USSD
                                </button>
                            </div>
                        </div>

                        {selectedInvoice.receipt_status ||
                        selectedInvoice.receipt_rejection_reason ? (
                            <InvoiceReceiptDetailsCard inv={selectedInvoice} />
                        ) : null}

                        {paymentTab === 'bank_transfer' ? (
                            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                                <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-bold uppercase tracking-wide text-slate-500">
                                            BookAddis Vendor Account
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setBankInstructionsOpen(true)
                                            }
                                            className="font-semibold text-teal-700 hover:underline"
                                        >
                                            Full instructions
                                        </button>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block">
                                            Beneficiary
                                        </span>
                                        <strong className="text-slate-900">
                                            {vendorDetails?.account_name ||
                                                'BookAddis Technologies PLC'}
                                        </strong>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block">
                                            Bank Name
                                        </span>
                                        <strong className="text-slate-900">
                                            {vendorDetails?.bank_name ||
                                                'Commercial Bank of Ethiopia (CBE)'}
                                        </strong>
                                    </div>
                                    {vendorDetails?.account_number ? (
                                        <div>
                                            <span className="text-slate-400 block">
                                                Account Number
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <strong className="font-mono text-sm text-teal-800">
                                                    {vendorDetails.account_number}
                                                </strong>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        copyRef(
                                                            vendorDetails.account_number!,
                                                        )
                                                    }
                                                    className="p-1 hover:bg-slate-100 rounded"
                                                    title="Copy account number"
                                                >
                                                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                                                </button>
                                            </div>
                                        </div>
                                    ) : null}
                                    {vendorDetails?.telebirr_merchant_id ? (
                                        <div>
                                            <span className="text-slate-400 block">
                                                Telebirr Merchant ID
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <strong className="font-mono text-sm text-slate-900">
                                                    {
                                                        vendorDetails.telebirr_merchant_id
                                                    }
                                                </strong>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        copyRef(
                                                            vendorDetails.telebirr_merchant_id!,
                                                        )
                                                    }
                                                    className="p-1 hover:bg-slate-100 rounded"
                                                    title="Copy Telebirr merchant ID"
                                                >
                                                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                                                </button>
                                            </div>
                                        </div>
                                    ) : null}
                                    <div className="border-t border-slate-100 pt-2 space-y-2">
                                        <div>
                                            <span className="text-slate-400 block">
                                                Final Amount to Transfer
                                            </span>
                                            <strong className="text-base font-extrabold text-teal-800">
                                                {selectedAmountLabel}
                                            </strong>
                                        </div>
                                        <div>
                                            <span className="text-amber-800 font-bold block">
                                                Quote Invoice Ref in Remarks:
                                            </span>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <strong className="font-mono text-slate-900">
                                                    {
                                                        selectedInvoice.payment_reference
                                                    }
                                                </strong>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        copyRef(
                                                            selectedInvoice.payment_reference,
                                                        )
                                                    }
                                                    className="p-1 hover:bg-slate-100 rounded"
                                                    title="Copy invoice reference"
                                                >
                                                    <Copy className="w-3 h-3 text-slate-500" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                                    <div className="rounded-xl border border-teal-200 bg-teal-50/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <span className="text-teal-900 font-semibold">
                                            Invoice{' '}
                                            <span className="font-mono font-bold">
                                                #{selectedInvoice.payment_reference}
                                            </span>
                                        </span>
                                        <span className="text-teal-950 font-extrabold text-sm">
                                            Final price: {selectedAmountLabel}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <Label htmlFor="receipt-channel">
                                                Payment Bank / Method
                                            </Label>
                                            <select
                                                id="receipt-channel"
                                                value={receiptChannel}
                                                onChange={(e) =>
                                                    setReceiptChannel(
                                                        e.target.value,
                                                    )
                                                }
                                                className="mt-1 w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800"
                                                disabled={submittingReceipt}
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
                                        <DateField
                                            id="receipt-date"
                                            label="Transfer Date"
                                            value={receiptPaidDate}
                                            onChange={setReceiptPaidDate}
                                            minDate={ADMIN_MIN_DATE}
                                            maxDate={new Date()}
                                            disabled={submittingReceipt}
                                            triggerClassName="h-10 rounded-xl bg-white"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <Label htmlFor="receipt-ref">
                                                Bank Transaction / FT Reference *
                                            </Label>
                                            <Input
                                                id="receipt-ref"
                                                placeholder="e.g. FT26336ABCDE"
                                                value={receiptReference}
                                                onChange={(e) =>
                                                    setReceiptReference(
                                                        e.target.value,
                                                    )
                                                }
                                                className="mt-1 h-10 rounded-xl bg-white font-mono"
                                                disabled={submittingReceipt}
                                            />
                                        </div>
                                        <div>
                                            <Label htmlFor="receipt-notes">
                                                Depositor / Branch Note (optional)
                                            </Label>
                                            <Input
                                                id="receipt-notes"
                                                placeholder="Paid from Momona CBE account"
                                                value={receiptNotes}
                                                onChange={(e) =>
                                                    setReceiptNotes(
                                                        e.target.value,
                                                    )
                                                }
                                                className="mt-1 h-10 rounded-xl bg-white"
                                                disabled={submittingReceipt}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="receipt-file">
                                            Upload Bank Receipt (Screenshot or PDF) *
                                        </Label>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <input
                                                ref={receiptFileInputRef}
                                                id="receipt-file"
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                                                onChange={(e) =>
                                                    void handleReceiptFileChange(
                                                        e,
                                                    )
                                                }
                                                className="hidden"
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={
                                                    uploadingReceipt ||
                                                    submittingReceipt
                                                }
                                                onClick={() =>
                                                    receiptFileInputRef.current?.click()
                                                }
                                                className="rounded-xl"
                                            >
                                                {uploadingReceipt ? (
                                                    <>
                                                        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                                        Uploading…
                                                    </>
                                                ) : (
                                                    <>
                                                        <Upload className="w-4 h-4 mr-1.5" />
                                                        {receiptUrl
                                                            ? 'Replace receipt file'
                                                            : 'Choose image or PDF'}
                                                    </>
                                                )}
                                            </Button>
                                            {receiptUrl ? (
                                                <a
                                                    href={receiptUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline truncate max-w-[260px]"
                                                >
                                                    {receiptFileName ||
                                                        (isPdfReceiptUrl(
                                                            receiptUrl,
                                                        )
                                                            ? 'Uploaded PDF receipt'
                                                            : 'Uploaded receipt image')}
                                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                                </a>
                                            ) : (
                                                <span className="text-xs text-slate-400">
                                                    JPG, PNG, WebP, or PDF up to 10MB
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                        <div className="text-xs text-slate-600">
                                            <span>
                                                Selected invoice final price:{' '}
                                                <strong className="text-brand-dark font-extrabold">
                                                    {selectedAmountLabel}
                                                </strong>
                                            </span>
                                            {pendingInvoices.length > 1 ? (
                                                <span className="block text-[11px] text-slate-400 mt-0.5">
                                                    Total across{' '}
                                                    {pendingInvoices.length}{' '}
                                                    unpaid invoices: {currency}{' '}
                                                    {pendingTotal.toLocaleString()}
                                                </span>
                                            ) : null}
                                        </div>
                                        <Button
                                            type="button"
                                            className="rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold"
                                            disabled={
                                                uploadingReceipt ||
                                                submittingReceipt
                                            }
                                            onClick={() => void submitReceipt()}
                                        >
                                            {submittingReceipt ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                                    Submitting…
                                                </>
                                            ) : selectedInvoice.receipt_status ===
                                              'submitted' ? (
                                                `Update payment receipt (${selectedAmountLabel})`
                                            ) : (
                                                `Submit payment receipt (${selectedAmountLabel})`
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                                <div className="rounded-xl border border-teal-200 bg-teal-50/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <span className="text-teal-900 font-semibold">
                                        Invoice{' '}
                                        <span className="font-mono font-bold">
                                            #{selectedInvoice.payment_reference}
                                        </span>
                                    </span>
                                    <span className="text-teal-950 font-extrabold text-sm">
                                        Final price: {selectedAmountLabel}
                                    </span>
                                </div>
                                {vendorDetails &&
                                vendorDetails.cbe_birr_enabled === false ? (
                                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                        <span>
                                            CBE Birr USSD push is currently
                                            unavailable for {selectedAmountLabel}
                                            . Transfer directly to our CBE
                                            account and upload your receipt for
                                            confirmation.
                                        </span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="rounded-lg bg-white shrink-0"
                                            onClick={() =>
                                                setPaymentTab('bank_transfer')
                                            }
                                        >
                                            Use Bank Transfer ({selectedAmountLabel})
                                        </Button>
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end justify-between">
                                            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end flex-1">
                                                <div className="min-w-[220px]">
                                                    <Label htmlFor="commission-msisdn">
                                                        CBE Birr mobile number
                                                    </Label>
                                                    <Input
                                                        id="commission-msisdn"
                                                        placeholder="0912345678"
                                                        value={payMsisdn}
                                                        onChange={(e) =>
                                                            setPayMsisdn(
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="mt-1 h-10 rounded-xl bg-white"
                                                        disabled={
                                                            paying ||
                                                            Boolean(
                                                                pendingPayRef,
                                                            )
                                                        }
                                                    />
                                                </div>
                                                <Button
                                                    type="button"
                                                    className="rounded-xl h-10 bg-teal-700 hover:bg-teal-800 text-white font-semibold"
                                                    disabled={
                                                        paying ||
                                                        Boolean(pendingPayRef)
                                                    }
                                                    onClick={() =>
                                                        void paySelected()
                                                    }
                                                >
                                                    {paying || pendingPayRef
                                                        ? 'Waiting for phone approval…'
                                                        : `Send CBE Birr prompt (${selectedAmountLabel})`}
                                                </Button>
                                            </div>
                                        </div>
                                        {cbeError ? (
                                            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
                                                <span>
                                                    CBE Birr prompt failed:{' '}
                                                    {cbeError}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setPaymentTab(
                                                            'bank_transfer',
                                                        )
                                                    }
                                                    className="font-bold text-teal-800 underline"
                                                >
                                                    Pay via Bank Transfer &amp;
                                                    Upload Receipt →
                                                </button>
                                            </div>
                                        ) : (
                                            <p className="text-xs text-slate-500">
                                                If the USSD prompt fails or times
                                                out, your invoice remains open so
                                                you can{' '}
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setPaymentTab(
                                                            'bank_transfer',
                                                        )
                                                    }
                                                    className="text-teal-700 underline font-semibold"
                                                >
                                                    pay by bank transfer and upload
                                                    the receipt
                                                </button>
                                                .
                                            </p>
                                        )}
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                ) : null}
            </section>

            <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                    Invoice history
                </h2>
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
                />
                <AdminDataTable
                    columns={historyColumns}
                    rows={invoices}
                    rowKey={(r) => r.id}
                    loading={loading}
                    emptyLabel="No invoices match your filters."
                    page={page}
                    pageSize={ADMIN_PAGE_SIZE}
                    total={invoices.length}
                    onPageChange={setPage}
                    columnPrefsKey={`hotel-invoices-${hotelId}`}
                    minTableWidth={1000}
                />
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
                <h2 className="font-bold text-brand-dark">Payout profile</h2>
                <p className="text-sm text-slate-500">
                    Bank details for prepaid net transfers. Commission rate:{' '}
                    <strong>
                        {formatCommissionRateLabel(
                            overview.payout_profile?.commission_percent,
                            overview.commission?.effective_commission_percent,
                        )}
                    </strong>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5 sm:col-span-2">
                        <Label>Account name</Label>
                        <Input
                            value={payoutForm.account_name}
                            onChange={(e) =>
                                setPayoutForm((f) => ({
                                    ...f,
                                    account_name: e.target.value,
                                }))
                            }
                            className="h-11 rounded-xl"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label>CBE account</Label>
                        <Input
                            value={payoutForm.cbe_account}
                            onChange={(e) =>
                                setPayoutForm((f) => ({
                                    ...f,
                                    cbe_account: e.target.value,
                                }))
                            }
                            className="h-11 rounded-xl"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Bank name</Label>
                        <Input
                            value={payoutForm.bank_name}
                            onChange={(e) =>
                                setPayoutForm((f) => ({
                                    ...f,
                                    bank_name: e.target.value,
                                }))
                            }
                            className="h-11 rounded-xl"
                        />
                    </div>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => void savePayout()}
                    disabled={savingPayout}
                    className="rounded-xl"
                >
                    {savingPayout ? 'Saving…' : 'Save payout profile'}
                </Button>
            </section>

            {/* Bank Transfer Instructions Modal */}
            <Modal
                isOpen={bankInstructionsOpen}
                onClose={() => setBankInstructionsOpen(false)}
                title="Bank Transfer Payment Instructions"
            >
                <div className="space-y-4 text-sm text-slate-700">
                    <p className="text-slate-600">
                        To settle your outstanding commission invoice via bank
                        transfer or mobile banking, please use the following
                        official BookAddis account details:
                    </p>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 font-mono text-xs">
                        <div>
                            <span className="text-slate-400 block font-sans text-xs">
                                Beneficiary Name:
                            </span>
                            <strong className="text-slate-900 text-sm">
                                {vendorDetails?.account_name ||
                                    'BookAddis Technologies PLC'}
                            </strong>
                        </div>
                        <div>
                            <span className="text-slate-400 block font-sans text-xs">
                                Bank Name:
                            </span>
                            <strong className="text-slate-900">
                                {vendorDetails?.bank_name ||
                                    'Commercial Bank of Ethiopia (CBE)'}
                            </strong>
                        </div>
                        <div>
                            <span className="text-slate-400 block font-sans text-xs">
                                Account Number:
                            </span>
                            {vendorDetails?.account_number ? (
                                <div className="flex items-center gap-2">
                                    <strong className="text-teal-800 text-sm">
                                        {vendorDetails.account_number}
                                    </strong>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            copyRef(
                                                vendorDetails.account_number!,
                                            )
                                        }
                                        className="p-1 hover:bg-slate-200 rounded"
                                        title="Copy account number"
                                    >
                                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                                    </button>
                                </div>
                            ) : (
                                <span className="font-sans text-slate-600">
                                    Contact BookAddis Finance for the bank account number.
                                </span>
                            )}
                        </div>
                        {vendorDetails?.telebirr_merchant_id ? (
                            <div>
                                <span className="text-slate-400 block font-sans text-xs">
                                    Telebirr Merchant ID:
                                </span>
                                <div className="flex items-center gap-2">
                                    <strong className="text-slate-900 text-sm">
                                        {vendorDetails.telebirr_merchant_id}
                                    </strong>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            copyRef(
                                                vendorDetails.telebirr_merchant_id!,
                                            )
                                        }
                                        className="p-1 hover:bg-slate-200 rounded"
                                        title="Copy Telebirr ID"
                                    >
                                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                                    </button>
                                </div>
                            </div>
                        ) : null}
                        <div className="border-t border-slate-200 pt-2">
                            <span className="text-amber-800 block font-sans text-xs font-bold">
                                Important Payment Reference:
                            </span>
                            <p className="text-slate-700 font-sans text-xs mt-0.5">
                                Please quote your Invoice Number (e.g.{' '}
                                {selectedInvoice?.payment_reference ||
                                    pendingInvoices[0]?.payment_reference ||
                                    'FA-YYYYMMDD-XXXXXX'}
                                ) in the transfer remarks and upload your receipt on this
                                billing page for faster confirmation.
                            </p>
                        </div>
                    </div>

                    <div className="flex justify-end pt-2">
                        <Button
                            type="button"
                            className="rounded-xl"
                            onClick={() => setBankInstructionsOpen(false)}
                        >
                            Understood
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Print / View PDF Invoice Modal */}
            <Modal
                isOpen={Boolean(invoiceForPrint)}
                onClose={() => setInvoiceForPrint(null)}
                title={`Commission Invoice #${invoiceForPrint?.payment_reference || ''}`}
            >
                {invoiceForPrint && (
                    <div className="space-y-6 text-sm">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                            <div>
                                <h3 className="text-lg font-extrabold text-slate-900">
                                    BookAddis Technologies PLC
                                </h3>
                                <p className="text-xs text-slate-500">
                                    Commission Invoice · Tax ID: 0078912345
                                </p>
                            </div>
                            <div className="text-right">
                                <span
                                    className={cn(
                                        'inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider',
                                        invoiceForPrint.status === 'paid'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-amber-100 text-amber-800',
                                    )}
                                >
                                    {invoiceForPrint.status === 'paid'
                                        ? 'Paid'
                                        : 'Outstanding'}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 text-xs">
                            <div>
                                <span className="text-slate-400 block font-bold uppercase">
                                    Invoice Number
                                </span>
                                <strong className="text-slate-900 font-mono text-sm">
                                    {invoiceForPrint.payment_reference}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block font-bold uppercase">
                                    Invoice Date
                                </span>
                                <strong className="text-slate-900">
                                    {formatAdminDate(invoiceForPrint.created_at)}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block font-bold uppercase">
                                    Billing Period
                                </span>
                                <strong className="text-slate-900">
                                    {formatPeriod(
                                        invoiceForPrint.period_start,
                                        invoiceForPrint.period_end,
                                    )}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 block font-bold uppercase">
                                    Payment Due Date
                                </span>
                                <strong className="text-slate-900">
                                    {invoiceForPrint.due_by
                                        ? formatAdminDate(invoiceForPrint.due_by)
                                        : 'Due upon receipt'}
                                </strong>
                            </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 overflow-hidden">
                            <table className="w-full text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-left">
                                    <tr>
                                        <th className="p-3">Description</th>
                                        <th className="p-3">Stay Outcomes</th>
                                        <th className="p-3 text-right">
                                            Total Commission
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td className="p-3 font-medium text-slate-800">
                                            OTA Platform Commission Fees (Direct &amp; POS
                                            reservations)
                                        </td>
                                        <td className="p-3 text-slate-600">
                                            {invoiceForPrint.booking_count != null
                                                ? `${invoiceForPrint.booking_count} bookings`
                                                : 'Stayed stays'}
                                        </td>
                                        <td className="p-3 text-right font-bold text-slate-900">
                                            {invoiceForPrint.currency}{' '}
                                            {Number(
                                                invoiceForPrint.amount,
                                            ).toLocaleString(undefined, {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                            })}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <InvoiceReceiptDetailsCard inv={invoiceForPrint} />

                        <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                            <Link
                                href={statementHref(
                                    hotelId,
                                    invoiceForPrint.period_start,
                                    invoiceForPrint.period_end,
                                )}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
                            >
                                <FileText className="w-4 h-4" />
                                View itemized reservation statement
                            </Link>

                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="rounded-xl"
                                    onClick={() => window.print()}
                                >
                                    <Printer className="w-4 h-4 mr-1.5" />
                                    Print Invoice
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    className="rounded-xl"
                                    onClick={() => setInvoiceForPrint(null)}
                                >
                                    Close
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
