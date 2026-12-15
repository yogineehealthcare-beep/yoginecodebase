import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { MessageSquare, RefreshCw, ShieldCheck, Truck } from 'lucide-react';
import {
  BusinessAddressesFields,
  type BusinessAddressesValue,
} from '../../components/admin/BusinessAddressesFields';
import { Button, FileUpload, Input, Skeleton } from '../../components/ui';
import { getAdminSettingsService, getWhatsAppAdminService } from '../../services';
import type { WhatsAppAdminSettings, WhatsAppMessageLogItem } from '../../types';
import { formatDate, paiseToRupees, rupeesToPaise } from '../../utils';

const DEFAULT_BUSINESS_ADDRESSES: BusinessAddressesValue = {
  officeLabel: 'Office',
  officeAddress:
    'Unit 304, Third Floor, Indu Dreams Building, Kansal Hotel Road, Above Aero Showroom, Rajarampuri 3rd Lane, Kolhapur, Maharashtra, India.',
  officePin: '',
  pharmacyLabel: 'Pharmacy',
  pharmacyName: 'M/s. Shri Shailam Ayurvedic Pharmacy',
  pharmacyAddress:
    'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani – 591237, Karnataka, India.',
};

export const SettingsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => getAdminSettingsService().getPublic(),
  });

  const [businessName, setBusinessName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [logoUrls, setLogoUrls] = useState<string[]>([]);
  const [shippingRupees, setShippingRupees] = useState(49);
  const [freeThresholdRupees, setFreeThresholdRupees] = useState(499);
  const [codAvailable, setCodAvailable] = useState(true);
  const [codChargeRupees, setCodChargeRupees] = useState(29);
  const [promoText, setPromoText] = useState('');
  const [announcementEnabled, setAnnouncementEnabled] = useState(true);
  const [businessAddresses, setBusinessAddresses] = useState<BusinessAddressesValue>(
    DEFAULT_BUSINESS_ADDRESSES,
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setBusinessName(settings.businessName);
    setBusinessEmail(settings.businessEmail);
    setBusinessPhone(settings.businessPhone);
    setBusinessAddress(settings.businessAddress);
    setLogoUrls(settings.logoUrl ? [settings.logoUrl] : []);
    setShippingRupees(paiseToRupees(settings.shippingChargePaise));
    setFreeThresholdRupees(paiseToRupees(settings.freeShippingThresholdPaise));
    setCodAvailable(settings.codAvailable);
    setCodChargeRupees(paiseToRupees(settings.codChargePaise));
    setPromoText(settings.promoText);
    setAnnouncementEnabled(settings.announcementEnabled);
    setBusinessAddresses({
      ...DEFAULT_BUSINESS_ADDRESSES,
      ...settings.cmsConfig?.businessAddresses,
    });
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await getAdminSettingsService().update({
        businessName,
        businessEmail,
        businessPhone,
        businessAddress,
        logoUrl: logoUrls[0] ?? '',
        shippingChargePaise: rupeesToPaise(shippingRupees),
        freeShippingThresholdPaise: rupeesToPaise(freeThresholdRupees),
        codAvailable,
        codChargePaise: rupeesToPaise(codChargeRupees),
        promoText,
        announcementEnabled,
        cmsConfig: {
          ...(settings?.cmsConfig ?? {}),
          businessAddresses,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Website settings saved');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-96 rounded-xl" />;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Website Settings</h1>
        <p className="text-sm text-text-secondary">
          Configure store identity, shipping fees, and Cash on Delivery rules.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold font-sans">Business Identity</h2>
          <FileUpload
            label="Website Logo (Optional)"
            multiple={false}
            maxFiles={1}
            urls={logoUrls}
            onChange={setLogoUrls}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Business Name"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
            <Input
              label="Business Email"
              type="email"
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
            />
            <Input
              label="Business Phone"
              value={businessPhone}
              onChange={(e) => setBusinessPhone(e.target.value)}
            />
            <Input
              label="Business Address"
              value={businessAddress}
              onChange={(e) => setBusinessAddress(e.target.value)}
            />
          </div>
        </div>

        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold font-sans">Office &amp; Pharmacy Addresses</h2>
          <BusinessAddressesFields value={businessAddresses} onChange={setBusinessAddresses} />
        </div>

        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold font-sans">Shipping &amp; Cash on Delivery</h2>
              <p className="text-xs text-text-secondary">
                Checkout shipping uses DTDC B2C Smart Express First 500 GM rates based on destination PIN.
              </p>
            </div>
            <Link
              to="/admin/shipping"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <Truck className="h-3.5 w-3.5" />
              Configure DTDC Tariffs &amp; PIN Rules
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Standard Shipping (₹)"
              type="number"
              value={shippingRupees}
              onChange={(e) => setShippingRupees(Number(e.target.value))}
            />
            <Input
              label="Free Shipping Above (₹)"
              type="number"
              value={freeThresholdRupees}
              onChange={(e) => setFreeThresholdRupees(Number(e.target.value))}
            />
            <Input
              label="COD Handling Fee (₹)"
              type="number"
              value={codChargeRupees}
              onChange={(e) => setCodChargeRupees(Number(e.target.value))}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={codAvailable}
              onChange={(e) => setCodAvailable(e.target.checked)}
              className="accent-primary h-4 w-4"
            />
            Enable Cash on Delivery (COD) at Checkout
          </label>
        </div>

        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold font-sans">Promotional Display</h2>
          <Input
            label="Default Promotional Text"
            value={promoText}
            onChange={(e) => setPromoText(e.target.value)}
          />
          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={announcementEnabled}
              onChange={(e) => setAnnouncementEnabled(e.target.checked)}
              className="accent-primary h-4 w-4"
            />
            Show Announcement Bar on Storefront
          </label>
        </div>

        <Button type="submit" size="lg" loading={saving}>
          Save Settings
        </Button>
      </form>

      <WhatsAppSettingsSection />
    </div>
  );
};

const WhatsAppSettingsSection: React.FC = () => {
  const [waConfig, setWaConfig] = useState<WhatsAppAdminSettings | null>(null);
  const [logs, setLogs] = useState<WhatsAppMessageLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [enabled, setEnabled] = useState(false);
  const [adminPhone, setAdminPhone] = useState('');
  const [sendCustomerUpdates, setSendCustomerUpdates] = useState(true);
  const [templateLanguage, setTemplateLanguage] = useState('en_US');
  const [adminOrderTemplate, setAdminOrderTemplate] = useState('');
  const [customerStatusTemplate, setCustomerStatusTemplate] = useState('');

  const loadWhatsApp = async () => {
    setLoading(true);
    try {
      const svc = getWhatsAppAdminService();
      const [cfg, logRows] = await Promise.all([svc.getConfig(), svc.getLogs(25)]);
      setWaConfig(cfg);
      setLogs(logRows);
      setEnabled(cfg.enabled);
      setAdminPhone(cfg.adminPhone ?? '');
      setSendCustomerUpdates(cfg.sendCustomerUpdates);
      setTemplateLanguage(cfg.templateLanguage || 'en_US');
      setAdminOrderTemplate(cfg.adminOrderTemplate ?? '');
      setCustomerStatusTemplate(cfg.customerStatusTemplate ?? '');
    } catch {
      // ignore initial error if endpoint unavailable
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWhatsApp();
  }, []);

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await getWhatsAppAdminService().updateConfig({
        enabled,
        adminPhone: adminPhone.trim(),
        sendCustomerUpdates,
        templateLanguage: templateLanguage.trim() || 'en_US',
        adminOrderTemplate: adminOrderTemplate.trim(),
        customerStatusTemplate: customerStatusTemplate.trim(),
      });
      setWaConfig(updated);
      toast.success('WhatsApp Business Cloud API settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save WhatsApp settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold font-sans flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" />
            WhatsApp Business Cloud API Automation
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Admin receives confirmed order alerts with Accept/Decline &amp; status buttons.
            Customers receive opted-in lifecycle updates.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void loadWhatsApp()}
          disabled={loading}
        >
          Refresh Logs
        </Button>
      </div>

      {waConfig && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-2.5 rounded-lg border border-border bg-bg-cream/60 flex items-center justify-between">
            <span className="text-text-secondary">Cloud API Token &amp; Phone ID</span>
            <span
              className={`font-semibold ${waConfig.apiConfigured ? 'text-emerald-700' : 'text-amber-700'}`}
            >
              {waConfig.apiConfigured
                ? `Configured (${waConfig.phoneNumberIdMasked || 'Set'})`
                : 'Not set in .env'}
            </span>
          </div>
          <div className="p-2.5 rounded-lg border border-border bg-bg-cream/60 flex items-center justify-between">
            <span className="text-text-secondary">Webhook Verify Token</span>
            <span
              className={`font-semibold ${waConfig.verifyTokenConfigured ? 'text-emerald-700' : 'text-amber-700'}`}
            >
              {waConfig.verifyTokenConfigured ? 'Configured' : 'Missing'}
            </span>
          </div>
          <div className="p-2.5 rounded-lg border border-border bg-bg-cream/60 flex items-center justify-between">
            <span className="text-text-secondary">App Secret Signature Check</span>
            <span
              className={`font-semibold flex items-center gap-1 ${
                waConfig.appSecretConfigured ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {waConfig.appSecretConfigured ? 'Verified' : 'Not configured in backend .env'}
            </span>
          </div>
        </div>
      )}

      <form onSubmit={handleSaveWhatsApp} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Admin WhatsApp Number (with country code)"
            placeholder="e.g. 9198XXXXXXXX"
            value={adminPhone}
            onChange={(e) => setAdminPhone(e.target.value)}
          />
          <Input
            label="Template Language Code"
            placeholder="en_US"
            value={templateLanguage}
            onChange={(e) => setTemplateLanguage(e.target.value)}
          />
          <Input
            label="Admin Order Utility Template (optional)"
            placeholder="Leave empty for interactive 24h session message"
            value={adminOrderTemplate}
            onChange={(e) => setAdminOrderTemplate(e.target.value)}
          />
          <Input
            label="Customer Status Utility Template (optional)"
            placeholder="Meta approved template name for >24h updates"
            value={customerStatusTemplate}
            onChange={(e) => setCustomerStatusTemplate(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-primary h-4 w-4"
            />
            Enable WhatsApp Order Notifications
          </label>
          <label className="flex items-center gap-2 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={sendCustomerUpdates}
              onChange={(e) => setSendCustomerUpdates(e.target.checked)}
              className="accent-primary h-4 w-4"
            />
            Send Lifecycle Updates to Opted-in Customers
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-text-secondary font-mono">
            Webhook URL: /api/v1/webhooks/whatsapp
          </span>
          <Button type="submit" size="sm" loading={saving}>
            Save WhatsApp Settings
          </Button>
        </div>
      </form>

      {/* Recent Message Logs */}
      <div className="space-y-2 pt-2 border-t border-border">
        <h3 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
          Recent WhatsApp Activity ({logs.length})
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-text-secondary py-2">
            No WhatsApp messages logged yet.
          </p>
        ) : (
          <div className="overflow-x-auto border border-border rounded-lg max-h-64 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-bg-cream text-text-secondary uppercase tracking-wider">
                <tr>
                  <th className="px-3 py-2">Dir</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-3 py-2">Action / Template</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 uppercase font-semibold">{log.direction}</td>
                    <td className="px-3 py-2">{log.recipientRole}</td>
                    <td className="px-3 py-2 font-mono">{log.recipientPhone || '—'}</td>
                    <td className="px-3 py-2">{log.templateOrAction || log.messageType}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          log.status === 'failed'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {log.status}
                      </span>
                      {log.errorMessage && (
                        <p className="text-[10px] text-error mt-0.5 max-w-xs truncate">
                          {log.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2 text-text-secondary">
                      {log.createdAt ? formatDate(log.createdAt) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
