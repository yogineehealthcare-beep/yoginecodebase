import React from 'react';
import type { FulfillmentStatus } from '../../types';
import { FULFILLMENT_LABELS, normalizeFulfillmentStatus } from '../../utils';
import { Badge, type BadgeProps } from './Badge';

const statusVariants: Record<FulfillmentStatus, BadgeProps['variant']> = {
  placed: 'info',
  accepted: 'primary',
  confirmed: 'primary',
  packed: 'gold',
  dispatched: 'warning',
  shipped: 'warning',
  reached_nearest_hub: 'info',
  out_for_delivery: 'warning',
  delivered: 'success',
  declined: 'error',
  cancelled: 'error',
  return_requested: 'warning',
  returned: 'secondary',
};

export const StatusBadge: React.FC<{ status: FulfillmentStatus }> = ({ status }) => {
  const norm = normalizeFulfillmentStatus(status);
  return <Badge variant={statusVariants[norm] ?? 'secondary'}>{FULFILLMENT_LABELS[norm] ?? status}</Badge>;
};
