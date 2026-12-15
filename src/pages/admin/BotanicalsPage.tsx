import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Edit,
  Eye,
  EyeOff,
  Leaf,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  ConfirmDialog,
  Input,
  Modal,
  Skeleton,
  Textarea,
} from '../../components/ui';
import { useAdminBotanicals } from '../../hooks';
import { getAdminBotanicalService, getAdminSettingsService } from '../../services';
import type { BotanicalIngredient } from '../../types';

export const BotanicalsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { data: botanicals = [], isLoading } = useAdminBotanicals();
  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => getAdminSettingsService().getPublic(),
  });

  const [eyebrow, setEyebrow] = useState('POTENT BOTANICALS');
  const [sectionTitle, setSectionTitle] = useState('Classical Ayurvedic Herbs in Yoginee Bhringa');
  const [sectionSubtitle, setSectionSubtitle] = useState(
    'Carefully balanced active botanicals infused in pure cold-pressed Til oil for wholesome root-to-tip revitalization.',
  );
  const [savingSection, setSavingSection] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BotanicalIngredient | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BotanicalIngredient | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [partUsed, setPartUsed] = useState('');
  const [quantity, setQuantity] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    const sec = settings?.cmsConfig?.botanicalsSection;
    if (!sec) return;
    if (sec.eyebrow !== undefined) setEyebrow(sec.eyebrow);
    if (sec.title !== undefined) setSectionTitle(sec.title);
    if (sec.subtitle !== undefined) setSectionSubtitle(sec.subtitle);
  }, [settings]);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'botanicals'] });
    await queryClient.invalidateQueries({ queryKey: ['botanicals'] });
  };

  const handleSaveSectionHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection(true);
    try {
      const currentCms = settings?.cmsConfig ?? {};
      await getAdminSettingsService().update({
        cmsConfig: {
          ...currentCms,
          botanicalsSection: {
            eyebrow: eyebrow.trim() || 'POTENT BOTANICALS',
            title: sectionTitle.trim() || 'Classical Ayurvedic Herbs in Yoginee Bhringa',
            subtitle: sectionSubtitle.trim(),
          },
        },
      });
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Potent Botanicals section header saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save section copy');
    } finally {
      setSavingSection(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setScientificName('');
    setPartUsed('');
    setQuantity('');
    setTagline('');
    setDescription('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (herb: BotanicalIngredient) => {
    setEditing(herb);
    setName(herb.name);
    setScientificName(herb.scientificName);
    setPartUsed(herb.partUsed ?? '');
    setQuantity(herb.quantity ?? '');
    setTagline(herb.tagline ?? '');
    setDescription(herb.description ?? '');
    setIsActive(herb.isActive);
    setModalOpen(true);
  };

  const handleSaveHerb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !scientificName.trim()) {
      toast.error('Please fill in Ingredient Name and Botanical Name.');
      return;
    }

    setSaving(true);
    try {
      const svc = getAdminBotanicalService();
      const computedTagline =
        tagline.trim() || [partUsed.trim(), quantity.trim()].filter(Boolean).join(' · ');
      const payload = {
        name: name.trim(),
        scientificName: scientificName.trim(),
        partUsed: partUsed.trim(),
        quantity: quantity.trim(),
        tagline: computedTagline,
        description: description.trim(),
        sortOrder: editing?.sortOrder ?? botanicals.length + 1,
        isActive,
      };
      if (editing) {
        await svc.update(editing.id, payload);
        toast.success('Botanical ingredient updated');
      } else {
        await svc.create(payload);
        toast.success('Botanical ingredient added');
      }
      await refresh();
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save botanical ingredient');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (herb: BotanicalIngredient) => {
    try {
      await getAdminBotanicalService().update(herb.id, { isActive: !herb.isActive });
      toast.success(herb.isActive ? 'Ingredient hidden from storefront' : 'Ingredient enabled');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update visibility');
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= botanicals.length) return;
    const ids = botanicals.map((b) => b.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    await getAdminBotanicalService().reorder(ids);
    toast.success('Botanical display order updated');
    await refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Potent Botanicals</h1>
          <p className="text-sm text-text-secondary">
            Manage the 10 authentic Ayurvedic ingredients, brief notes, part used, and composition quantities.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Add Botanical Herb
        </Button>
      </div>

      {/* Section Header Copy Editor */}
      <form
        onSubmit={handleSaveSectionHeader}
        className="bg-white border border-border rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold font-sans text-text-primary">
            Section Heading &amp; Introduction
          </h2>
          <Button
            type="submit"
            size="sm"
            loading={savingSection}
            leftIcon={<Save className="h-4 w-4" />}
          >
            Save Section Copy
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Eyebrow Label"
            value={eyebrow}
            onChange={(e) => setEyebrow(e.target.value)}
            placeholder="POTENT BOTANICALS"
          />
          <Input
            label="Section Heading"
            value={sectionTitle}
            onChange={(e) => setSectionTitle(e.target.value)}
            placeholder="Classical Ayurvedic Herbs in Yoginee Bhringa"
          />
        </div>
        <Textarea
          label="Intro Paragraph"
          rows={2}
          value={sectionSubtitle}
          onChange={(e) => setSectionSubtitle(e.target.value)}
        />
      </form>

      {/* Botanical Cards List */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      ) : botanicals.length === 0 ? (
        <div className="bg-white border border-dashed border-border rounded-xl p-10 text-center space-y-3">
          <Leaf className="h-10 w-10 text-gold mx-auto" />
          <h2 className="text-lg font-bold text-text-primary font-sans">No botanical cards yet</h2>
          <p className="text-sm text-text-secondary max-w-md mx-auto">
            Add active Ayurvedic herbs to display the Potent Botanicals grid on your homepage.
          </p>
          <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
            Add First Herb
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {botanicals.map((herb, idx) => (
            <div
              key={herb.id}
              className="bg-white border border-border rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-lg text-text-primary">{herb.name}</h3>
                    <p className="text-xs italic text-text-secondary">{herb.scientificName}</p>
                  </div>
                  <Badge variant={herb.isActive ? 'success' : 'warning'}>
                    {herb.isActive ? 'Active' : 'Disabled'}
                  </Badge>
                </div>

                {(herb.partUsed || herb.quantity || herb.tagline) && (
                  <p className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1 inline-block">
                    {herb.partUsed && herb.quantity
                      ? `${herb.partUsed} · ${herb.quantity}`
                      : herb.tagline}
                  </p>
                )}

                {herb.description && (
                  <p className="text-sm text-text-secondary leading-relaxed">{herb.description}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === botanicals.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleActive(herb)}
                    className="p-1.5 rounded hover:bg-gray-100 cursor-pointer"
                    title={herb.isActive ? 'Disable on homepage' : 'Enable on homepage'}
                  >
                    {herb.isActive ? (
                      <Eye className="h-4 w-4 text-success" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEdit(herb)}
                    leftIcon={<Edit className="h-3.5 w-3.5" />}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(herb)}
                    className="text-error hover:bg-red-50"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Botanical Ingredient'}
        size="lg"
      >
        <form onSubmit={handleSaveHerb} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Ingredient Name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bhringraj"
              required
            />
            <Input
              label="Scientific / Botanical Name *"
              value={scientificName}
              onChange={(e) => setScientificName(e.target.value)}
              placeholder="e.g. Eclipta Alba"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Part Used"
              value={partUsed}
              onChange={(e) => setPartUsed(e.target.value)}
              placeholder="e.g. Whole plant Churna"
            />
            <Input
              label="Quantity (per 10 ml)"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="e.g. 2.0 mg"
            />
          </div>

          <Input
            label="Optional Subtitle / Summary"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Optional summary line"
          />

          <Textarea
            label="Optional Notes"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional formulation notes..."
          />

          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-primary h-4 w-4"
            />
            Show on public homepage Potent Botanicals section
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Update Ingredient' : 'Add Ingredient'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await getAdminBotanicalService().delete(deleteTarget.id);
          toast.success('Botanical ingredient deleted');
          setDeleteTarget(null);
          await refresh();
        }}
        title="Delete Botanical Ingredient"
        message={`Delete "${deleteTarget?.name}" from Potent Botanicals? This immediately removes it from the storefront.`}
        confirmText="Delete"
        isDanger
      />
    </div>
  );
};
