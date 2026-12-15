import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Truck, Search, Plus, Trash2, Save, Edit2, MapPin, CheckCircle2 } from 'lucide-react';
import { getAdminShippingService } from '../../services';
import type { IAdminShippingConfig } from '../../services/contracts';
import type {
  ShippingEstimateGroup,
  ShippingPinRule,
  ShippingQuote,
  ShippingTariff,
  ShippingTariffCode,
} from '../../types';
import { formatPrice, paiseToRupees, rupeesToPaise } from '../../utils';
import { Button, Input, Select, Skeleton } from '../../components/ui';

const TARIFF_LABELS: Record<ShippingTariffCode, string> = {
  city: 'Ichalkaranji City (Local)',
  regional: 'Regional (Maharashtra)',
  zonal: 'Zonal (MP, Gujarat, CG & Hubs)',
  metro: 'Metro Cities',
  roi: 'Rest of India (ROI)',
  special: 'Special Destination',
};

const ESTIMATE_GROUP_OPTIONS: { value: ShippingEstimateGroup; label: string }[] = [
  { value: 'kolhapur_sangli_satara', label: 'Kolhapur / Sangli / Satara (2 days)' },
  { value: 'rest_of_maharashtra', label: 'Rest of Maharashtra (3–4 days)' },
  { value: 'outside_maharashtra', label: 'Outside Maharashtra (5–6 days)' },
];

const EMPTY_RULE_FORM: Omit<ShippingPinRule, 'id'> = {
  pinPattern: '',
  district: '',
  state: 'Maharashtra',
  tariffCode: 'regional',
  estimateGroup: 'rest_of_maharashtra',
  estimatedDaysLabel: '3–4 days',
  notes: '',
  isActive: true,
  priority: 100,
};

export const ShippingSettingsPage: React.FC = () => {
  const [config, setConfig] = useState<IAdminShippingConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [tariffDrafts, setTariffDrafts] = useState<
    Record<string, { label: string; description: string; first500gRupees: number; isActive: boolean }>
  >({});
  const [savingTariff, setSavingTariff] = useState<string | null>(null);

  const [surchargeRupees, setSurchargeRupees] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [estimates, setEstimates] = useState<IAdminShippingConfig['estimatesConfig']>({
    kolhapur_sangli_satara: '2 days',
    rest_of_maharashtra: '3–4 days',
    outside_maharashtra: '5–6 days',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // PIN tester
  const [testPin, setTestPin] = useState('416115');
  const [testState, setTestState] = useState('Maharashtra');
  const [testCity, setTestCity] = useState('Ichalkaranji');
  const [testingQuote, setTestingQuote] = useState(false);
  const [quoteResult, setQuoteResult] = useState<ShippingQuote | null>(null);

  // PIN Rules CRUD
  const [rules, setRules] = useState<ShippingPinRule[]>([]);
  const [rulesPage, setRulesPage] = useState(1);
  const [rulesTotalPages, setRulesTotalPages] = useState(1);
  const [rulesTotal, setRulesTotal] = useState(0);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [ruleSearch, setRuleSearch] = useState('');
  const [ruleTariffFilter, setRuleTariffFilter] = useState('');

  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [ruleForm, setRuleForm] = useState<Omit<ShippingPinRule, 'id'>>(EMPTY_RULE_FORM);
  const [savingRule, setSavingRule] = useState(false);

  const loadConfig = async () => {
    setLoadingConfig(true);
    try {
      const data = await getAdminShippingService().getConfig();
      setConfig(data);
      const drafts: typeof tariffDrafts = {};
      data.tariffs.forEach((t) => {
        drafts[t.code] = {
          label: t.label,
          description: t.description,
          first500gRupees: paiseToRupees(t.first500gPaise),
          isActive: t.isActive,
        };
      });
      setTariffDrafts(drafts);
      setSurchargeRupees(paiseToRupees(data.surchargePaise));
      setTaxPercent(data.taxPercent);
      setEstimates(data.estimatesConfig);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load DTDC shipping config');
    } finally {
      setLoadingConfig(false);
    }
  };

  const loadRules = async (page = rulesPage) => {
    setRulesLoading(true);
    try {
      const res = await getAdminShippingService().getPinRules({
        search: ruleSearch.trim() || undefined,
        tariffCode: ruleTariffFilter || undefined,
        page,
        perPage: 15,
      });
      setRules(res.data);
      setRulesTotal(res.meta.total);
      setRulesTotalPages(Math.max(1, res.meta.lastPage));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load PIN mapping rules');
    } finally {
      setRulesLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  useEffect(() => {
    void loadRules(rulesPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesPage, ruleTariffFilter]);

  const handleSaveTariff = async (tariff: ShippingTariff) => {
    const draft = tariffDrafts[tariff.code];
    if (!draft) return;
    setSavingTariff(tariff.code);
    try {
      const updated = await getAdminShippingService().updateTariff(tariff.code, {
        label: draft.label.trim() || tariff.label,
        description: draft.description.trim(),
        first500gPaise: rupeesToPaise(Math.max(0, Number(draft.first500gRupees) || 0)),
        isActive: draft.isActive,
      });
      setConfig((prev) =>
        prev
          ? {
              ...prev,
              tariffs: prev.tariffs.map((t) => (t.code === tariff.code ? updated : t)),
            }
          : prev,
      );
      toast.success(`Updated ${updated.label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save tariff');
    } finally {
      setSavingTariff(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await getAdminShippingService().updateSettings({
        surchargePaise: rupeesToPaise(Math.max(0, Number(surchargeRupees) || 0)),
        taxPercent: Math.max(0, Math.min(100, Number(taxPercent) || 0)),
        estimatesConfig: estimates,
      });
      toast.success('Shipping surcharge, tax and delivery estimates updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save shipping settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(testPin.trim())) {
      toast.error('Enter a valid 6-digit PIN code');
      return;
    }
    setTestingQuote(true);
    try {
      const q = await getAdminShippingService().getQuote({
        pinCode: testPin.trim(),
        state: testState.trim() || undefined,
        city: testCity.trim() || undefined,
      });
      setQuoteResult(q);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Quote lookup failed');
    } finally {
      setTestingQuote(false);
    }
  };

  const openCreateRule = () => {
    setEditingRuleId(null);
    setRuleForm(EMPTY_RULE_FORM);
    setShowRuleForm(true);
  };

  const openEditRule = (rule: ShippingPinRule) => {
    setEditingRuleId(rule.id);
    setRuleForm({
      pinPattern: rule.pinPattern,
      district: rule.district,
      state: rule.state,
      tariffCode: rule.tariffCode,
      estimateGroup: rule.estimateGroup,
      estimatedDaysLabel: rule.estimatedDaysLabel,
      notes: rule.notes ?? '',
      isActive: rule.isActive,
      priority: rule.priority,
    });
    setShowRuleForm(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleForm.pinPattern.trim()) {
      toast.error('PIN code or prefix pattern is required');
      return;
    }
    setSavingRule(true);
    try {
      const payload: Omit<ShippingPinRule, 'id'> = {
        ...ruleForm,
        pinPattern: ruleForm.pinPattern.trim(),
        district: ruleForm.district.trim(),
        state: ruleForm.state.trim(),
        estimatedDaysLabel: ruleForm.estimatedDaysLabel.trim(),
        notes: ruleForm.notes.trim(),
        priority: Number(ruleForm.priority) || 100,
      };
      if (editingRuleId) {
        await getAdminShippingService().updatePinRule(editingRuleId, payload);
        toast.success('PIN rule updated');
      } else {
        await getAdminShippingService().createPinRule(payload);
        toast.success('PIN rule created');
      }
      setShowRuleForm(false);
      await loadRules(editingRuleId ? rulesPage : 1);
      if (!editingRuleId) setRulesPage(1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save PIN rule');
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRule = async (rule: ShippingPinRule) => {
    try {
      await getAdminShippingService().deletePinRule(rule.id);
      toast.success(`Deleted rule ${rule.pinPattern}`);
      await loadRules(rulesPage);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete PIN rule');
    }
  };

  if (loadingConfig) {
    return (
      <div className="space-y-4 max-w-5xl">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2.5">
            <Truck className="h-6 w-6 text-primary" />
            DTDC B2C Smart Express Shipping
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            Configured on First 500 GM flat slab rates per order. Shipping is NOT multiplied by item
            quantity and uses destination PIN/state classification.
          </p>
        </div>
      </div>

      {/* 1. First 500 GM Slab Rates */}
      <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold font-sans">Destination Zone Rates (First 500 GM Slab)</h2>
            <p className="text-xs text-text-secondary">
              Edit the flat shipping rate charged per destination zone across India.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {config?.tariffs.map((tariff) => {
            const draft = tariffDrafts[tariff.code] ?? {
              label: tariff.label,
              description: tariff.description,
              first500gRupees: paiseToRupees(tariff.first500gPaise),
              isActive: tariff.isActive,
            };
            return (
              <div
                key={tariff.code}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3.5 rounded-lg border border-border bg-bg-cream/50 items-end"
              >
                <div className="md:col-span-3">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary mb-1">
                    {tariff.code}
                  </span>
                  <Input
                    label="Zone Name"
                    value={draft.label}
                    onChange={(e) =>
                      setTariffDrafts((prev) => ({
                        ...prev,
                        [tariff.code]: { ...draft, label: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="md:col-span-4">
                  <Input
                    label="Covered Regions"
                    value={draft.description}
                    onChange={(e) =>
                      setTariffDrafts((prev) => ({
                        ...prev,
                        [tariff.code]: { ...draft, description: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    label="First 500 GM (₹)"
                    type="number"
                    min={0}
                    value={draft.first500gRupees}
                    onChange={(e) =>
                      setTariffDrafts((prev) => ({
                        ...prev,
                        [tariff.code]: { ...draft, first500gRupees: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div className="md:col-span-1 flex items-center md:pb-2.5">
                  <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.isActive}
                      onChange={(e) =>
                        setTariffDrafts((prev) => ({
                          ...prev,
                          [tariff.code]: { ...draft, isActive: e.target.checked },
                        }))
                      }
                      className="accent-primary h-4 w-4"
                    />
                    Active
                  </label>
                </div>
                <div className="md:col-span-2 flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    leftIcon={<Save className="h-3.5 w-3.5" />}
                    loading={savingTariff === tariff.code}
                    onClick={() => void handleSaveTariff(tariff)}
                  >
                    Save
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Surcharge, Tax & Delivery Estimates */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-bold font-sans">Surcharge, Tax &amp; Delivery Estimates</h2>
          <p className="text-xs text-text-secondary">
            Estimated delivery windows shown across PDP, checkout, customer orders, and WhatsApp
            messages (never shown as guaranteed dates).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Optional Flat Shipping Surcharge (₹)"
            type="number"
            min={0}
            value={surchargeRupees}
            onChange={(e) => setSurchargeRupees(Number(e.target.value))}
          />
          <Input
            label="Optional Shipping Tax (%)"
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={taxPercent}
            onChange={(e) => setTaxPercent(Number(e.target.value))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            label="Kolhapur, Sangli & Satara Estimate"
            value={estimates.kolhapur_sangli_satara}
            onChange={(e) =>
              setEstimates((prev) => ({ ...prev, kolhapur_sangli_satara: e.target.value }))
            }
          />
          <Input
            label="Rest of Maharashtra Estimate"
            value={estimates.rest_of_maharashtra}
            onChange={(e) =>
              setEstimates((prev) => ({ ...prev, rest_of_maharashtra: e.target.value }))
            }
          />
          <Input
            label="Outside Maharashtra Estimate"
            value={estimates.outside_maharashtra}
            onChange={(e) =>
              setEstimates((prev) => ({ ...prev, outside_maharashtra: e.target.value }))
            }
          />
        </div>

        <Button type="submit" size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} loading={savingSettings}>
          Save Shipping Settings
        </Button>
      </form>

      {/* 3. Live PIN Tester */}
      <form
        onSubmit={handleTestQuote}
        className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" />
          <h2 className="text-base font-bold font-sans">Live PIN Quote Tester</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <Input
            label="6-Digit PIN Code"
            maxLength={6}
            value={testPin}
            onChange={(e) => setTestPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <Input
            label="State (optional)"
            value={testState}
            onChange={(e) => setTestState(e.target.value)}
          />
          <Input
            label="City / District (optional)"
            value={testCity}
            onChange={(e) => setTestCity(e.target.value)}
          />
          <Button type="submit" variant="outline" loading={testingQuote}>
            Check DTDC Rate
          </Button>
        </div>

        {quoteResult && (
          <div className="p-3.5 rounded-lg bg-primary/5 border border-primary/20 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-primary font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {quoteResult.tariffLabel} ({quoteResult.tariffCode.toUpperCase()})
                {quoteResult.matchedDistrict ? ` · ${quoteResult.matchedDistrict}` : ''}
                {quoteResult.matchedState ? `, ${quoteResult.matchedState}` : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-text-primary">
              <span>
                Shipping: <strong>{formatPrice(quoteResult.shippingPaise)}</strong>
              </span>
              <span>
                Est. Delivery: <strong>{quoteResult.estimatedDelivery}</strong>
              </span>
              {quoteResult.matchedPinPattern && (
                <span className="text-text-secondary font-mono">
                  Rule: {quoteResult.matchedPinPattern}
                </span>
              )}
            </div>
          </div>
        )}
      </form>

      {/* 4. PIN Code & Prefix Mapping Rules */}
      <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold font-sans">PIN Code &amp; Prefix Mapping Rules ({rulesTotal})</h2>
            <p className="text-xs text-text-secondary">
              Exact 6-digit PINs (e.g. 416115), 2–5 digit prefixes (e.g. 416, 400, 110), or 3-digit
              ranges (e.g. 500-509). Higher priority wins.
            </p>
          </div>
          <Button type="button" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateRule}>
            Add PIN Rule
          </Button>
        </div>

        {showRuleForm && (
          <form
            onSubmit={handleSaveRule}
            className="p-4 rounded-xl border border-primary/30 bg-bg-cream space-y-3"
          >
            <h3 className="text-sm font-bold">
              {editingRuleId ? 'Edit PIN Mapping Rule' : 'New PIN Mapping Rule'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="PIN / Prefix / Range *"
                placeholder="e.g. 416115 or 416 or 780-788"
                value={ruleForm.pinPattern}
                onChange={(e) => setRuleForm((p) => ({ ...p, pinPattern: e.target.value }))}
              />
              <Input
                label="District / City"
                value={ruleForm.district}
                onChange={(e) => setRuleForm((p) => ({ ...p, district: e.target.value }))}
              />
              <Input
                label="State"
                value={ruleForm.state}
                onChange={(e) => setRuleForm((p) => ({ ...p, state: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Select
                label="DTDC Tariff Zone"
                value={ruleForm.tariffCode}
                options={(Object.keys(TARIFF_LABELS) as ShippingTariffCode[]).map((code) => ({
                  value: code,
                  label: TARIFF_LABELS[code],
                }))}
                onChange={(e) =>
                  setRuleForm((p) => ({ ...p, tariffCode: e.target.value as ShippingTariffCode }))
                }
              />
              <Select
                label="Delivery Estimate Group"
                value={ruleForm.estimateGroup}
                options={ESTIMATE_GROUP_OPTIONS}
                onChange={(e) => {
                  const group = e.target.value as ShippingEstimateGroup;
                  const defaultLabel =
                    group === 'kolhapur_sangli_satara'
                      ? estimates.kolhapur_sangli_satara
                      : group === 'rest_of_maharashtra'
                        ? estimates.rest_of_maharashtra
                        : estimates.outside_maharashtra;
                  setRuleForm((p) => ({
                    ...p,
                    estimateGroup: group,
                    estimatedDaysLabel: defaultLabel,
                  }));
                }}
              />
              <Input
                label="Override Days Label"
                value={ruleForm.estimatedDaysLabel}
                onChange={(e) => setRuleForm((p) => ({ ...p, estimatedDaysLabel: e.target.value }))}
              />
              <Input
                label="Priority"
                type="number"
                value={ruleForm.priority}
                onChange={(e) => setRuleForm((p) => ({ ...p, priority: Number(e.target.value) }))}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={ruleForm.isActive}
                  onChange={(e) => setRuleForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="accent-primary h-4 w-4"
                />
                Rule Active
              </label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowRuleForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={savingRule}>
                  {editingRuleId ? 'Update Rule' : 'Save Rule'}
                </Button>
              </div>
            </div>
          </form>
        )}

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search PIN, district or state..."
              value={ruleSearch}
              onChange={(e) => setRuleSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setRulesPage(1);
                  void loadRules(1);
                }
              }}
              className="w-full h-9 pl-9 pr-3 text-sm rounded-lg border border-border focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <Select
            value={ruleTariffFilter}
            options={[
              { value: '', label: 'All Zones' },
              ...(Object.keys(TARIFF_LABELS) as ShippingTariffCode[]).map((c) => ({
                value: c,
                label: TARIFF_LABELS[c],
              })),
            ]}
            onChange={(e) => {
              setRuleTariffFilter(e.target.value);
              setRulesPage(1);
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setRulesPage(1);
              void loadRules(1);
            }}
          >
            Search
          </Button>
        </div>

        {/* Rules table */}
        <div className="overflow-x-auto border border-border rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-bg-cream text-text-secondary uppercase tracking-wider">
              <tr>
                <th className="px-3 py-2.5">Pattern</th>
                <th className="px-3 py-2.5">District / State</th>
                <th className="px-3 py-2.5">Tariff</th>
                <th className="px-3 py-2.5">Estimate</th>
                <th className="px-3 py-2.5">Priority</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rulesLoading ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-text-secondary">
                    Loading PIN mapping rules...
                  </td>
                </tr>
              ) : rules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-text-secondary">
                    No PIN rules match your filter.
                  </td>
                </tr>
              ) : (
                rules.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2.5 font-mono font-bold text-text-primary">
                      {r.pinPattern}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.district ? `${r.district}, ` : ''}
                      {r.state}
                    </td>
                    <td className="px-3 py-2.5 uppercase font-semibold text-primary">
                      {r.tariffCode}
                    </td>
                    <td className="px-3 py-2.5">{r.estimatedDaysLabel}</td>
                    <td className="px-3 py-2.5">{r.priority}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          r.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {r.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditRule(r)}
                          className="p-1.5 rounded hover:bg-gray-100 text-text-secondary hover:text-primary cursor-pointer"
                          title="Edit rule"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRule(r)}
                          className="p-1.5 rounded hover:bg-red-50 text-text-secondary hover:text-error cursor-pointer"
                          title="Delete rule"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {rulesTotalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-text-secondary">
            <span>
              Page {rulesPage} of {rulesTotalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={rulesPage <= 1}
                onClick={() => setRulesPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={rulesPage >= rulesTotalPages}
                onClick={() => setRulesPage((p) => Math.min(rulesTotalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
