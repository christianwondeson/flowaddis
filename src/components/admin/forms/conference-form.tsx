'use client';

import React, { useState } from 'react';
import {
    ConferenceProductEditor,
    type ConferenceFormValues,
} from '@/components/admin/products/conference-product-editor';
import {
    adminProductsFetch,
    buildConferenceApiPayload,
    type AdminHotelOption,
} from '@/lib/admin-products-api';
import { toast } from 'sonner';

interface ConferenceFormProps {
    hotels?: AdminHotelOption[];
    onCancel: () => void;
    onSuccess?: () => void;
}

export const ConferenceForm: React.FC<ConferenceFormProps> = ({
    hotels,
    onCancel,
    onSuccess,
}) => {
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (values: ConferenceFormValues) => {
        setSaving(true);
        try {
            await adminProductsFetch('conferences', {
                method: 'POST',
                body: JSON.stringify(buildConferenceApiPayload(values)),
            });
            toast.success('Conference hall saved');
            onSuccess?.();
            onCancel();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Save failed');
        } finally {
            setSaving(false);
        }
    };

    return (
        <ConferenceProductEditor
            hotels={hotels}
            saving={saving}
            onCancel={onCancel}
            onSubmit={handleSubmit}
        />
    );
};
