import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Edit,
  Eye,
  EyeOff,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  ConfirmDialog,
  FileUpload,
  Input,
  Modal,
  Skeleton,
  Textarea,
} from '../../components/ui';
import { useAdminCertificates } from '../../hooks';
import { getAdminCertificateService } from '../../services';
import type { Certificate } from '../../types';

export const CertificatesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { data: certificates = [], isLoading } = useAdminCertificates();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Certificate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Certificate | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [issuingOrganization, setIssuingOrganization] = useState('');
  const [issuedDate, setIssuedDate] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [pdfs, setPdfs] = useState<string[]>([]);
  const [isPublished, setIsPublished] = useState(true);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'certificates'] });
    await queryClient.invalidateQueries({ queryKey: ['certificates'] });
  };

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setIssuingOrganization('');
    setIssuedDate('');
    setDescription('');
    setImages([]);
    setPdfs([]);
    setIsPublished(true);
    setModalOpen(true);
  };

  const openEdit = (cert: Certificate) => {
    setEditing(cert);
    setTitle(cert.title);
    setIssuingOrganization(cert.issuingOrganization);
    setIssuedDate(cert.issuedDate || '');
    setDescription(cert.description || '');
    setImages(cert.imageUrl ? [cert.imageUrl] : []);
    setPdfs(cert.pdfUrl ? [cert.pdfUrl] : []);
    setIsPublished(cert.isPublished);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Certificate title is required.');
      return;
    }
    if (!issuingOrganization.trim()) {
      toast.error('Issuing organisation is required.');
      return;
    }

    setSaving(true);
    try {
      const svc = getAdminCertificateService();
      const payload = {
        title: title.trim(),
        issuingOrganization: issuingOrganization.trim(),
        issuedDate: issuedDate.trim(),
        description: description.trim(),
        imageUrl: images[0] || null,
        pdfUrl: pdfs[0] || null,
        sortOrder: editing?.sortOrder ?? certificates.length + 1,
        isPublished,
      };

      if (editing) {
        await svc.update(editing.id, payload);
        toast.success('Certificate updated');
      } else {
        await svc.create(payload);
        toast.success('Certificate added');
      }
      await refresh();
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save certificate');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (cert: Certificate) => {
    try {
      await getAdminCertificateService().update(cert.id, {
        isPublished: !cert.isPublished,
      });
      toast.success(!cert.isPublished ? 'Published to storefront' : 'Unpublished from storefront');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update status');
    }
  };

  const moveOrder = async (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= certificates.length) return;
    const copy = [...certificates];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    try {
      await getAdminCertificateService().reorder(copy.map((c) => c.id));
      toast.success('Order updated');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reorder certificates');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await getAdminCertificateService().delete(deleteTarget.id);
      toast.success('Certificate deleted');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Certificates &amp; Achievements</h1>
          <p className="text-sm text-text-secondary">
            Manage authentic certifications, awards, recognitions, and optional PDF documents displayed on the homepage.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Add Certificate
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      ) : certificates.length === 0 ? (
        <div className="bg-white border border-dashed border-border rounded-xl p-10 text-center space-y-3">
          <div className="h-12 w-12 rounded-full bg-amber-50 text-primary mx-auto flex items-center justify-center">
            <Award className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-text-primary font-sans">
            No certificates or achievements yet
          </h2>
          <p className="text-sm text-text-secondary max-w-md mx-auto">
            Upload verified certifications, awards, or quality accreditations here. Only published entries appear on your public storefront.
          </p>
          <div className="pt-2">
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Upload First Certificate
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {certificates.map((cert, idx) => (
            <div
              key={cert.id}
              className="bg-white border border-border rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center"
            >
              <div className="w-full sm:w-36 h-28 rounded-lg border border-border bg-gray-50 overflow-hidden shrink-0 flex items-center justify-center">
                {cert.imageUrl ? (
                  <img
                    src={cert.imageUrl}
                    alt={cert.title}
                    className="w-full h-full object-contain"
                  />
                ) : cert.pdfUrl ? (
                  <div className="flex flex-col items-center gap-1 text-primary px-2 text-center">
                    <FileText className="h-7 w-7" />
                    <span className="text-[11px] font-medium">PDF Document</span>
                  </div>
                ) : (
                  <Award className="h-8 w-8 text-text-secondary/50" />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-text-primary font-sans truncate">
                    {cert.title}
                  </h3>
                  <Badge variant={cert.isPublished ? 'success' : 'warning'}>
                    {cert.isPublished ? 'Published' : 'Unpublished'}
                  </Badge>
                </div>
                <p className="text-xs font-medium text-text-secondary">
                  {cert.issuingOrganization}
                  {cert.issuedDate ? ` · ${cert.issuedDate}` : ''}
                </p>
                {cert.description && (
                  <p className="text-sm text-text-secondary line-clamp-2">{cert.description}</p>
                )}
                {cert.pdfUrl && (
                  <div className="pt-1">
                    <a
                      href={cert.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline"
                    >
                      <FileText className="h-3.5 w-3.5" /> Open attached PDF
                    </a>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void moveOrder(idx, -1)}
                  disabled={idx === 0}
                  title="Move up"
                  className="p-2 rounded-lg border border-border hover:bg-gray-50 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void moveOrder(idx, 1)}
                  disabled={idx === certificates.length - 1}
                  title="Move down"
                  className="p-2 rounded-lg border border-border hover:bg-gray-50 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={cert.isPublished ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  onClick={() => void togglePublish(cert)}
                >
                  {cert.isPublished ? 'Unpublish' : 'Publish'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Edit className="h-3.5 w-3.5" />}
                  onClick={() => openEdit(cert)}
                >
                  Edit
                </Button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(cert)}
                  title="Delete certificate"
                  className="p-2 rounded-lg border border-red-200 text-error hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Certificate / Achievement' : 'Add Certificate / Achievement'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Certificate or Achievement Title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. AYUSH GMP Quality Certification"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Issuing Organisation *"
              value={issuingOrganization}
              onChange={(e) => setIssuingOrganization(e.target.value)}
              placeholder="e.g. Ministry of AYUSH / State Licensing Authority"
              required
            />
            <Input
              label="Date / Year of Issue"
              value={issuedDate}
              onChange={(e) => setIssuedDate(e.target.value)}
              placeholder="e.g. March 2025"
            />
          </div>

          <Textarea
            label="Short Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Concise summary describing the certification, standard, or award."
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FileUpload
              label="Certificate Image (Optional if PDF supplied)"
              folder="certificates"
              multiple={false}
              maxFiles={1}
              urls={images}
              onChange={setImages}
            />

            <FileUpload
              label="PDF Document (Optional)"
              folder="certificates"
              isPdf
              multiple={false}
              maxFiles={1}
              urls={pdfs}
              onChange={setPdfs}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-text-primary cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="rounded border-border text-primary focus:ring-primary"
            />
            Publish publicly on the homepage
          </label>

          <div className="flex justify-end gap-3 pt-3 border-t border-border">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Save Certificate'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Certificate"
        message={`Remove "${deleteTarget?.title}"? Any uploaded image or PDF associated only with this record will also be removed.`}
        confirmText="Delete"
        isDanger
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
