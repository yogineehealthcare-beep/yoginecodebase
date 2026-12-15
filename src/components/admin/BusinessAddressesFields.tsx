import React from 'react';
import { Input, Textarea } from '../ui';
import type { StorefrontCmsConfig } from '../../types';

export type BusinessAddressesValue = NonNullable<StorefrontCmsConfig['businessAddresses']>;

interface BusinessAddressesFieldsProps {
  value: BusinessAddressesValue;
  onChange: (next: BusinessAddressesValue) => void;
}

/**
 * Shared Office & Pharmacy address fields rendered in Admin Settings and Content CMS.
 * Stored in `cmsConfig.businessAddresses`, independent of customer delivery addresses.
 */
export const BusinessAddressesFields: React.FC<BusinessAddressesFieldsProps> = ({
  value,
  onChange,
}) => (
  <div className="space-y-4">
    <p className="text-xs text-text-secondary">
      Displayed in the storefront Contact section and Contact Us page. Completely separate from
      customer checkout delivery addresses.
    </p>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <Input
        label="Office Address Label"
        value={value.officeLabel ?? ''}
        onChange={(e) => onChange({ ...value, officeLabel: e.target.value })}
      />
      <div className="sm:col-span-2">
        <Input
          label="Office PIN Code (leave empty until confirmed)"
          value={value.officePin ?? ''}
          placeholder="Unfilled until confirmed"
          onChange={(e) => onChange({ ...value, officePin: e.target.value })}
        />
      </div>
    </div>

    <Textarea
      label="Office Address"
      rows={2}
      value={value.officeAddress ?? ''}
      onChange={(e) => onChange({ ...value, officeAddress: e.target.value })}
    />

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
      <Input
        label="Pharmacy Address Label"
        value={value.pharmacyLabel ?? ''}
        onChange={(e) => onChange({ ...value, pharmacyLabel: e.target.value })}
      />
      <Input
        label="Pharmacy Name"
        value={value.pharmacyName ?? ''}
        onChange={(e) => onChange({ ...value, pharmacyName: e.target.value })}
      />
    </div>

    <Textarea
      label="Pharmacy Address"
      rows={2}
      value={value.pharmacyAddress ?? ''}
      onChange={(e) => onChange({ ...value, pharmacyAddress: e.target.value })}
    />
  </div>
);
