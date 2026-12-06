'use client';

import React, { useState } from 'react';
import {
    ShuttleProductEditor,
    type ShuttleFormValues,
} from '@/components/admin/products/shuttle-product-editor';
import {
    adminProductsFetch,
    buildShuttleApiPayload,
    type AdminHotelOption,
} from '@/lib/admin-products-api';
import { toast } from 'sonner';

interface ShuttleFormProps {
    hotels?: AdminHotelOption[];
    onCancel: () => void;
    onSuccess?: () => void;
}

export const ShuttleForm: React.FC<ShuttleFormProps> = ({
    hotels,
    onCancel,
    onSuccess,
}) => {
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (values: ShuttleFormValues) => {
        setSaving(true);
        try {
            await adminProductsFetch('shuttles', {
                method: 'POST',
                body: JSON.stringify(buildShuttleApiPayload(values)),
            });
            toast.success('Shuttle saved');
            onSuccess?.();
            onCancel();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Save failed');
        } finally {
            setSaving(false);
        }
    };

    return (
        <ShuttleProductEditor
            hotels={hotels}
            saving={saving}
            onCancel={onCancel}
            onSubmit={handleSubmit}
        />
    );
};
