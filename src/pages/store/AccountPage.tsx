import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores';
import type { Address, AddressType } from '../../types';

const profileSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Valid 10-digit mobile number required'),
});

const addressSchema = z.object({
  addressType: z.enum(['home', 'office', 'other']),
  label: z.string().max(60).optional().or(z.literal('')),
  name: z.string().min(2, 'Recipient name required'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Valid 10-digit mobile number required'),
  houseNumber: z.string().min(1, 'House / Flat / Unit number required'),
  street: z.string().min(2, 'Building / Street required'),
  area: z.string().min(2, 'Area / Locality required'),
  landmark: z.string().max(191).optional().or(z.literal('')),
  city: z.string().min(2, 'City required'),
  state: z.string().min(2, 'State required'),
  pinCode: z
    .string()
    .regex(/^(?:\d{6})?$/, 'Enter a 6-digit PIN code or leave blank until confirmed'),
  isDefault: z.boolean().optional(),
});

type AddressFormValues = z.infer<typeof addressSchema>;

export const AccountPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    customer,
    updateCustomerProfile,
    addAddress,
    updateAddress,
    setDefaultAddress,
    removeAddress,
    logoutCustomer,
  } = useAuthStore();
  const needsPhoneCompletion = Boolean(customer && !customer.phone);
  const [manageSection, setManageSection] = useState<'none' | 'profile' | 'addresses'>(
    searchParams.get('complete_profile') === '1' || needsPhoneCompletion
      ? 'profile'
      : searchParams.get('tab') === 'addresses'
        ? 'addresses'
        : 'none',
  );
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [savingAddr, setSavingAddr] = useState(false);

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: customer?.name ?? '', phone: customer?.phone ?? '' },
  });

  const addrForm = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      addressType: 'home',
      label: 'Home',
      name: customer?.name ?? '',
      phone: customer?.phone ?? '',
      houseNumber: '',
      street: '',
      area: '',
      landmark: '',
      city: '',
      state: 'Maharashtra',
      pinCode: '',
      isDefault: false,
    },
  });

  useEffect(() => {
    if (customer) {
      profileForm.reset({ name: customer.name ?? '', phone: customer.phone ?? '' });
      if (!editingAddressId) {
        addrForm.reset({
          addressType: 'home',
          label: 'Home',
          name: customer.name ?? '',
          phone: customer.phone ?? '',
          houseNumber: '',
          street: '',
          area: '',
          landmark: '',
          city: '',
          state: 'Maharashtra',
          pinCode: '',
          isDefault: customer.addresses.length === 0,
        });
      }
    }
  }, [customer, profileForm, addrForm, editingAddressId]);

  useEffect(() => {
    if (searchParams.get('linked') === '1') {
      toast.success('Google Sign-In linked to your account.');
    } else if (searchParams.get('oauth_error') === 'email_mismatch') {
      toast.error('The selected Google email does not match your account email.');
    }
  }, [searchParams]);

  if (!customer) return null;

  const onSaveProfile = async (vals: z.infer<typeof profileSchema>) => {
    try {
      await updateCustomerProfile(vals);
      toast.success('Profile updated');
      const nextPath = searchParams.get('next');
      if (nextPath && nextPath.startsWith('/') && !nextPath.startsWith('/admin') && nextPath !== '/account') {
        navigate(nextPath, { replace: true });
      } else {
        setManageSection('none');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const startEditAddress = (addr: Address) => {
    setEditingAddressId(addr.id ?? null);
    addrForm.reset({
      addressType: addr.addressType ?? 'home',
      label: addr.label ?? (addr.addressType ? addr.addressType[0].toUpperCase() + addr.addressType.slice(1) : 'Home'),
      name: addr.name,
      phone: addr.phone,
      houseNumber: addr.houseNumber,
      street: addr.street,
      area: addr.area,
      landmark: addr.landmark ?? '',
      city: addr.city,
      state: addr.state,
      pinCode: addr.pinCode ?? '',
      isDefault: Boolean(addr.isDefault),
    });
  };

  const resetAddrFormToNew = () => {
    setEditingAddressId(null);
    addrForm.reset({
      addressType: 'home',
      label: 'Home',
      name: customer.name ?? '',
      phone: customer.phone ?? '',
      houseNumber: '',
      street: '',
      area: '',
      landmark: '',
      city: '',
      state: 'Maharashtra',
      pinCode: '',
      isDefault: customer.addresses.length === 0,
    });
  };

  const onSubmitAddress = async (vals: AddressFormValues) => {
    setSavingAddr(true);
    try {
      const payload = {
        ...vals,
        label: vals.label?.trim() || (vals.addressType[0].toUpperCase() + vals.addressType.slice(1)),
        email: customer.email,
      };
      if (editingAddressId) {
        await updateAddress(editingAddressId, payload);
        toast.success('Address updated');
      } else {
        await addAddress(payload);
        toast.success('Address added to your address book');
      }
      resetAddrFormToNew();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save address');
    } finally {
      setSavingAddr(false);
    }
  };

  const handleSetDefault = async (id?: string) => {
    if (!id) return;
    try {
      await setDefaultAddress(id);
      toast.success('Default delivery address updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update default address');
    }
  };

  const handleRemoveAddress = async (id?: string) => {
    if (!id) return;
    try {
      await removeAddress(id);
      if (editingAddressId === id) {
        resetAddrFormToNew();
      }
      toast.success('Address removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove address');
    }
  };

  const handleLogout = async () => {
    await logoutCustomer();
    toast.success('Signed out successfully.');
    navigate('/', { replace: true });
  };

  const watchedType = addrForm.watch('addressType');

  return (
    <main className="page-shell">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>Account</span>
        <span>/</span>
        <Link to="/shop">Shop collection</Link>
      </nav>

      <span className="eyebrow">Your account</span>
      <h1>
        Hello, <em>{customer.name || 'there'}.</em>
      </h1>

      {!customer.phone && (
        <div className="mt-4 p-4 border border-[#d4bd92] bg-[#f7f4ec] text-xs text-[#1d1916]">
          <strong>Complete your profile:</strong> Please add your 10-digit mobile number below so
          we can coordinate order dispatch and delivery.
        </div>
      )}

      <div className="account-grid">
        <Link to="/wishlist" className="account-card">
          <span className="eyebrow">Saved</span>
          <h2>Your wishlist</h2>
          <p>Products you have saved for later.</p>
        </Link>

        <Link to="/account/orders" className="account-card">
          <span className="eyebrow">Orders &amp; Tracking</span>
          <h2>Your orders</h2>
          <p>View order history and manual dispatch progress.</p>
        </Link>

        <button type="button" className="account-card" onClick={() => void handleLogout()}>
          <span className="eyebrow">Session</span>
          <h2>Sign out</h2>
          <p>End your session on this device ({customer.email}).</p>
        </button>
      </div>

      <div className="mt-12 border-t border-[var(--line)] pt-8">
        <div className="flex flex-wrap items-center gap-6 mb-6 text-[11px]">
          <button
            type="button"
            className="text-link"
            onClick={() => setManageSection((s) => (s === 'profile' ? 'none' : 'profile'))}
          >
            Edit profile details
          </button>
          <button
            type="button"
            className="text-link"
            onClick={() => setManageSection((s) => (s === 'addresses' ? 'none' : 'addresses'))}
          >
            Manage saved addresses ({customer.addresses.length})
          </button>
          {customer.googleConnected ? (
            <span className="text-[#5c534a]">Google Sign-In: Connected</span>
          ) : (
            <a href="/auth/google/redirect?mode=link&redirect=%2Faccount" className="text-link">
              Link Google account
            </a>
          )}
        </div>

        {manageSection === 'profile' && (
          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="auth-form max-w-md">
            <label>
              Full name
              <input {...profileForm.register('name')} />
            </label>
            {profileForm.formState.errors.name && (
              <p className="auth-error">{profileForm.formState.errors.name.message}</p>
            )}
            <label>
              Mobile number
              <input {...profileForm.register('phone')} placeholder="10-digit mobile number" />
            </label>
            {profileForm.formState.errors.phone && (
              <p className="auth-error">{profileForm.formState.errors.phone.message}</p>
            )}
            <button type="submit" className="primary-button">
              Save details
            </button>
          </form>
        )}

        {manageSection === 'addresses' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-4">
            <div className="space-y-4">
              {customer.addresses.length === 0 ? (
                <div className="account-card">
                  <p className="text-sm text-[#6b6156]">
                    No saved delivery addresses yet. Add your Home, Office, or Other address using the form.
                  </p>
                </div>
              ) : (
                customer.addresses.map((addr, i) => (
                  <div key={addr.id ?? i} className="account-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="chk-addr-type-badge">
                          {addr.label || (addr.addressType ? addr.addressType.toUpperCase() : 'HOME')}
                        </span>
                        {addr.addressType && addr.label?.toLowerCase() !== addr.addressType && (
                          <span className="text-[11px] uppercase tracking-wider text-[#7a6d5e]">
                            ({addr.addressType})
                          </span>
                        )}
                      </div>
                      {addr.isDefault && <span className="chk-default-badge">Default</span>}
                    </div>
                    <p className="mt-2 font-medium text-[#242321]">{addr.name}</p>
                    <p className="text-sm text-[#4e473f]">
                      {addr.houseNumber}, {addr.street}, {addr.area}
                      {addr.landmark ? `, ${addr.landmark}` : ''}
                    </p>
                    <p className="text-sm text-[#4e473f]">
                      {addr.city}, {addr.state}
                      {addr.pinCode ? ` - ${addr.pinCode}` : ' (PIN to be confirmed)'}
                    </p>
                    <p className="mt-1 text-xs text-[#6e6357]">Mobile: {addr.phone}</p>
                    {(!addr.pinCode || addr.notes) && (
                      <p className="mt-2 text-xs text-[#8a5d19] bg-[#f8efe0] border border-[#dfc394] px-2.5 py-1.5 rounded">
                        {addr.notes || 'Please verify building/road spelling and enter a valid 6-digit PIN code before live delivery.'}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 mt-3 text-xs">
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => startEditAddress(addr)}
                      >
                        Edit
                      </button>
                      {!addr.isDefault && addr.id && (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => void handleSetDefault(addr.id)}
                        >
                          Set as default
                        </button>
                      )}
                      {addr.id && (
                        <button
                          type="button"
                          className="text-link text-[#8b2f24]"
                          onClick={() => void handleRemoveAddress(addr.id)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={addrForm.handleSubmit(onSubmitAddress)} className="auth-form !my-0 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  {editingAddressId ? 'Edit Saved Address' : 'Add New Address'}
                </h2>
                {editingAddressId && (
                  <button type="button" className="text-link text-xs" onClick={resetAddrFormToNew}>
                    Cancel edit
                  </button>
                )}
              </div>

              <div>
                <span className="block text-xs font-medium mb-1.5">Address type</span>
                <div className="chk-addr-type-pills">
                  {(['home', 'office', 'other'] as AddressType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`chk-addr-type-pill ${watchedType === t ? 'is-selected' : ''}`}
                      onClick={() => {
                        addrForm.setValue('addressType', t);
                        if (!addrForm.getValues('label')) {
                          addrForm.setValue('label', t[0].toUpperCase() + t.slice(1));
                        }
                      }}
                    >
                      {t[0].toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <label>
                Address label (e.g. Home, Office)
                <input {...addrForm.register('label')} placeholder="Home / Office / Other" />
              </label>
              <label>
                Recipient full name *
                <input {...addrForm.register('name')} />
                {addrForm.formState.errors.name && (
                  <p className="auth-error">{addrForm.formState.errors.name.message}</p>
                )}
              </label>
              <label>
                Mobile number *
                <input {...addrForm.register('phone')} placeholder="10-digit mobile number" />
                {addrForm.formState.errors.phone && (
                  <p className="auth-error">{addrForm.formState.errors.phone.message}</p>
                )}
              </label>
              <label>
                House / Flat / Unit no. *
                <input {...addrForm.register('houseNumber')} />
                {addrForm.formState.errors.houseNumber && (
                  <p className="auth-error">{addrForm.formState.errors.houseNumber.message}</p>
                )}
              </label>
              <label>
                Building / Street *
                <input {...addrForm.register('street')} />
                {addrForm.formState.errors.street && (
                  <p className="auth-error">{addrForm.formState.errors.street.message}</p>
                )}
              </label>
              <label>
                Area / Locality *
                <input {...addrForm.register('area')} />
                {addrForm.formState.errors.area && (
                  <p className="auth-error">{addrForm.formState.errors.area.message}</p>
                )}
              </label>
              <label>
                Landmark (optional)
                <input {...addrForm.register('landmark')} placeholder="Near landmark / showroom" />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label>
                  City *
                  <input {...addrForm.register('city')} />
                </label>
                <label>
                  State *
                  <input {...addrForm.register('state')} />
                </label>
                <label>
                  PIN code *
                  <input {...addrForm.register('pinCode')} maxLength={6} placeholder="6 digits" />
                </label>
              </div>
              {addrForm.formState.errors.pinCode && (
                <p className="auth-error">{addrForm.formState.errors.pinCode.message}</p>
              )}

              <label className="flex items-center gap-2 text-xs !flex-row cursor-pointer pt-1">
                <input type="checkbox" {...addrForm.register('isDefault')} className="!w-auto" />
                <span>Set as default delivery address</span>
              </label>

              <button type="submit" className="primary-button" disabled={savingAddr}>
                {savingAddr ? 'Saving…' : editingAddressId ? 'Update Address' : 'Save Address'}
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
};
