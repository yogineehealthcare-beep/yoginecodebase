import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, Eye, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { ProductVisual } from '../../components/product';
import { ProductMediaManager } from '../../components/admin/ProductMediaManager';
import { ProductCardImagesManager } from '../../components/admin/ProductCardImagesManager';
import {
  Button, Input, Modal, PriceDisplay, Select, Skeleton, Textarea,
} from '../../components/ui';
import { useCategories } from '../../hooks';
import { getAdminProductService, getMediaService } from '../../services';
import type {
  ProductBadge, ProductCertificate, ProductMediaItem, ProductStatus, ProductVariant,
} from '../../types';
import {
  generateId,
  paiseToRupees,
  resolveProductMediaItems,
  rupeesToPaise,
  slugify,
  syncProductMediaPayload,
} from '../../utils';

const schema = z.object({
  name: z.string().min(2, 'Product name is required'),
  slug: z.string().min(2, 'Slug is required'),
  sku: z.string().min(2, 'SKU is required'),
  categoryId: z.string().min(1, 'Select a category'),
  mrpRupees: z.coerce.number().min(1, 'MRP must be greater than 0'),
  priceRupees: z.coerce.number().min(1, 'Selling price must be greater than 0'),
  stock: z.coerce.number().min(0),
  lowStockThreshold: z.coerce.number().min(0),
  weightGrams: z
    .string()
    .optional()
    .refine(
      (v) => !v || v.trim() === '' || (/^\d+$/.test(v.trim()) && Number(v.trim()) >= 1 && Number(v.trim()) <= 50000),
      'Weight must be between 1 and 50000 grams',
    ),
  shortDescription: z.string().min(5, 'Short description is required'),
  description: z.string().min(10, 'Full description is required'),
  ingredients: z.string().min(2, 'Ingredients list is required'),
  usage: z.string().min(2, 'Usage instructions are required'),
  safetyInfo: z.string().min(2, 'Safety info is required'),
  additionalDetails: z.string().optional(),
  badge: z.enum(['', 'new', 'bestseller', 'limited', 'sale']),
  status: z.enum(['published', 'draft', 'archived']),
  isFeatured: z.boolean(),
  isBestSeller: z.boolean(),
});

type ProductFormValues = z.infer<typeof schema>;

export const ProductFormPage: React.FC = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: categories = [] } = useCategories();
  const [mediaItems, setMediaItems] = useState<ProductMediaItem[]>([]);
  const [desktopCardImage, setDesktopCardImage] = useState<string | null>(null);
  const [mobileCardImage, setMobileCardImage] = useState<string | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [certificate, setCertificate] = useState<ProductCertificate>({
    enabled: false,
    title: '',
    authority: '',
    number: '',
    issueDate: '',
    filePath: null,
    fileUrl: null,
  });
  const [certUploading, setCertUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(Boolean(id));

  const form = useForm<ProductFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema) as any,
    defaultValues: {
      name: '',
      slug: '',
      sku: '',
      categoryId: 'cat-1',
      mrpRupees: 499,
      priceRupees: 399,
      stock: 50,
      lowStockThreshold: 10,
      weightGrams: '',
      shortDescription: '',
      description: '',
      ingredients: '',
      usage: '',
      safetyInfo: '',
      additionalDetails: '',
      badge: '',
      status: 'published',
      isFeatured: false,
      isBestSeller: false,
    },
  });

  const watchedValues = form.watch();

  useEffect(() => {
    if (!id) return;
    setFetching(true);
    void getAdminProductService()
      .getById(id)
      .then((p) => {
        if (!p) return;
        form.reset({
          name: p.name,
          slug: p.slug,
          sku: p.sku,
          categoryId: p.categoryId,
          mrpRupees: paiseToRupees(p.mrpPaise),
          priceRupees: paiseToRupees(p.pricePaise),
          stock: p.stock,
          lowStockThreshold: p.lowStockThreshold,
          weightGrams: p.weightGrams != null ? String(p.weightGrams) : '',
          shortDescription: p.shortDescription,
          description: p.description,
          ingredients: p.ingredients,
          usage: p.usage,
          safetyInfo: p.safetyInfo,
          additionalDetails: p.additionalDetails ?? '',
          badge: p.badge,
          status: p.status,
          isFeatured: p.isFeatured,
          isBestSeller: p.isBestSeller,
        });
        setMediaItems(resolveProductMediaItems(p, false));
        setDesktopCardImage(p.desktopCardImage ?? null);
        setMobileCardImage(p.mobileCardImage ?? null);
        setVariants(p.variants);
        setCertificate({
          enabled: Boolean(p.certificate?.enabled),
          title: p.certificate?.title ?? '',
          authority: p.certificate?.authority ?? '',
          number: p.certificate?.number ?? '',
          issueDate: p.certificate?.issueDate ?? '',
          filePath: p.certificate?.filePath ?? null,
          fileUrl: p.certificate?.fileUrl ?? null,
        });
      })
      .finally(() => setFetching(false));
  }, [id, form]);

  const syncedMedia = syncProductMediaPayload(mediaItems);

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        id: `v-${generateId().slice(0, 6)}`,
        name: '',
        sku: `${watchedValues.sku || 'YH'}-V${prev.length + 1}`,
        mrpPaise: rupeesToPaise(watchedValues.mrpRupees || 499),
        pricePaise: rupeesToPaise(watchedValues.priceRupees || 399),
        stock: 25,
        isDefault: prev.length === 0,
      },
    ]);
  };

  const updateVariant = (idx: number, patch: Partial<ProductVariant>) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  };

  const onSubmit = async (vals: ProductFormValues) => {
    if (syncedMedia.mediaItems.filter((m) => m.isEnabled).length === 0) {
      toast.error('Please upload and enable at least one product image or video.');
      return;
    }
    setLoading(true);
    try {
      const hasCertificateData =
        certificate.enabled ||
        certificate.title.trim() !== '' ||
        certificate.number.trim() !== '' ||
        (certificate.authority ?? '').trim() !== '' ||
        (certificate.issueDate ?? '').trim() !== '' ||
        Boolean(certificate.filePath);

      const payload = {
        name: vals.name,
        slug: vals.slug,
        sku: vals.sku,
        categoryId: vals.categoryId,
        mrpPaise: rupeesToPaise(vals.mrpRupees),
        pricePaise: rupeesToPaise(vals.priceRupees),
        stock: variants.length > 0 ? variants.reduce((s, v) => s + v.stock, 0) : vals.stock,
        lowStockThreshold: vals.lowStockThreshold,
        weightGrams:
          vals.weightGrams && vals.weightGrams.trim() !== '' ? Number(vals.weightGrams.trim()) : null,
        shortDescription: vals.shortDescription,
        description: vals.description,
        ingredients: vals.ingredients,
        usage: vals.usage,
        safetyInfo: vals.safetyInfo,
        additionalDetails: vals.additionalDetails,
        badge: vals.badge as ProductBadge,
        status: vals.status as ProductStatus,
        isFeatured: vals.isFeatured,
        isBestSeller: vals.isBestSeller,
        images: syncedMedia.images,
        desktopCardImage,
        mobileCardImage,
        videoUrl: syncedMedia.videoUrl,
        mediaItems: syncedMedia.mediaItems,
        variants: variants.map((v) => {
          const cleanName = v.name?.trim() ?? '';
          return {
            ...v,
            name: cleanName !== '' ? cleanName : null,
          };
        }),
        certificate: hasCertificateData
          ? {
              enabled: certificate.enabled,
              title: certificate.title.trim(),
              authority: (certificate.authority ?? '').trim(),
              number: certificate.number.trim(),
              issueDate: (certificate.issueDate ?? '').trim(),
              filePath: certificate.filePath ?? null,
            }
          : null,
      };

      const svc = getAdminProductService();
      if (isEdit && id) {
        await svc.update(id, payload);
        toast.success('Product updated');
      } else {
        await svc.create(payload);
        toast.success('Product created');
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      navigate('/admin/products');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="space-y-4 max-w-4xl">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/admin/products')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold text-text-primary">
            {isEdit ? 'Edit Product' : 'Add New Product'}
          </h1>
        </div>
        <Button variant="outline" leftIcon={<Eye className="h-4 w-4" />} onClick={() => setPreviewOpen(true)}>
          Preview Card
        </Button>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold font-sans">Basic Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Product Name *"
              {...form.register('name', {
                onChange: (e) => {
                  if (!isEdit) form.setValue('slug', slugify(e.target.value));
                },
              })}
              error={form.formState.errors.name?.message}
            />
            <Input label="URL Slug *" {...form.register('slug')} error={form.formState.errors.slug?.message} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input label="SKU *" {...form.register('sku')} error={form.formState.errors.sku?.message} />
            <Select
              label="Category *"
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              {...form.register('categoryId')}
              error={form.formState.errors.categoryId?.message}
            />
            <Select
              label="Visibility Status"
              options={[
                { value: 'published', label: 'Published (Live)' },
                { value: 'draft', label: 'Draft (Hidden)' },
                { value: 'archived', label: 'Archived' },
              ]}
              {...form.register('status')}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Input
              label="Original MRP (₹) *"
              type="number"
              {...form.register('mrpRupees', {
                onChange: (e) => {
                  const mrp = rupeesToPaise(Number(e.target.value) || 0);
                  setVariants((prev) => (prev.length === 1 ? [{ ...prev[0], mrpPaise: mrp }] : prev));
                },
              })}
              error={form.formState.errors.mrpRupees?.message}
            />
            <Input
              label="Selling Price (₹) *"
              type="number"
              {...form.register('priceRupees', {
                onChange: (e) => {
                  const price = rupeesToPaise(Number(e.target.value) || 0);
                  setVariants((prev) =>
                    prev.length === 1 ? [{ ...prev[0], pricePaise: price }] : prev,
                  );
                },
              })}
              error={form.formState.errors.priceRupees?.message}
            />
            <Input
              label="Base Stock"
              type="number"
              {...form.register('stock', {
                onChange: (e) => {
                  const stockVal = Math.max(0, Number(e.target.value) || 0);
                  setVariants((prev) =>
                    prev.length === 1 ? [{ ...prev[0], stock: stockVal }] : prev,
                  );
                },
              })}
            />
            <Input label="Low Stock Alert" type="number" {...form.register('lowStockThreshold')} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
            <Input
              label="Pack Weight (grams, optional)"
              type="number"
              min={1}
              max={50000}
              placeholder="Optional (leave blank if N/A)"
              {...form.register('weightGrams')}
              error={form.formState.errors.weightGrams?.message}
            />
            <Select
              label="Product Badge"
              options={[
                { value: '', label: 'None' },
                { value: 'bestseller', label: 'Best Seller' },
                { value: 'new', label: 'New' },
                { value: 'sale', label: 'Offer / Sale' },
                { value: 'limited', label: 'Limited' },
              ]}
              {...form.register('badge')}
            />
            <label className="flex items-center gap-2.5 pt-6 text-sm font-medium cursor-pointer">
              <input type="checkbox" {...form.register('isFeatured')} className="accent-primary h-4 w-4" />
              Featured Product
            </label>
            <label className="flex items-center gap-2.5 pt-6 text-sm font-medium cursor-pointer">
              <input type="checkbox" {...form.register('isBestSeller')} className="accent-primary h-4 w-4" />
              Best Seller Carousel
            </label>
          </div>
        </div>

        {/* Ordered Multi-Image & Video Media Gallery */}
        <div className="bg-white border border-border rounded-xl p-5 sm:p-6">
          <ProductMediaManager items={mediaItems} onChange={setMediaItems} />
        </div>

        {/* Dedicated Responsive Storefront Card Artwork */}
        <ProductCardImagesManager
          desktopCardImage={desktopCardImage}
          mobileCardImage={mobileCardImage}
          fallbackProductImage={syncedMedia.images[0]}
          productName={watchedValues.name}
          onChange={({ desktopCardImage: nextDesktop, mobileCardImage: nextMobile }) => {
            setDesktopCardImage(nextDesktop);
            setMobileCardImage(nextMobile);
          }}
        />

        {/* Variants */}
        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold font-sans">Pack Sizes / Variants</h2>
              <p className="text-xs text-text-secondary">
                Optional pack sizes with independent pricing and stock.
              </p>
            </div>
            <Button size="sm" variant="outline" leftIcon={<Plus className="h-4 w-4" />} onClick={addVariant}>
              Add Variant
            </Button>
          </div>

          {variants.map((v, idx) => (
            <div
              key={v.id}
              className="grid grid-cols-2 sm:grid-cols-7 gap-2.5 p-3 rounded-lg border border-border bg-gray-50 items-end"
            >
              <Input
                label="Size / Variant (Optional)"
                placeholder="Optional (e.g. 100 ml)"
                value={v.name ?? ''}
                onChange={(e) => updateVariant(idx, { name: e.target.value })}
              />
              <Input
                label="SKU"
                value={v.sku}
                onChange={(e) => updateVariant(idx, { sku: e.target.value })}
              />
              <Input
                label="MRP (₹)"
                type="number"
                value={paiseToRupees(v.mrpPaise)}
                onChange={(e) => updateVariant(idx, { mrpPaise: rupeesToPaise(Number(e.target.value)) })}
              />
              <Input
                label="Price (₹)"
                type="number"
                value={paiseToRupees(v.pricePaise)}
                onChange={(e) =>
                  updateVariant(idx, { pricePaise: rupeesToPaise(Number(e.target.value)) })
                }
              />
              <Input
                label="Stock"
                type="number"
                value={v.stock}
                onChange={(e) => updateVariant(idx, { stock: Number(e.target.value) })}
              />
              <Input
                label="Weight (g)"
                type="number"
                min={1}
                placeholder="Optional"
                value={v.weightGrams != null ? String(v.weightGrams) : ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  updateVariant(idx, {
                    weightGrams: raw !== '' ? Math.max(1, Number(raw)) : null,
                  });
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 className="h-4 w-4 text-error" />
              </Button>
            </div>
          ))}
        </div>

        {/* Descriptions */}
        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold font-sans">Descriptions &amp; Formulation Info</h2>
          <Input
            label="Short Description *"
            {...form.register('shortDescription')}
            error={form.formState.errors.shortDescription?.message}
          />
          <Textarea
            label="Full Description *"
            {...form.register('description')}
            error={form.formState.errors.description?.message}
          />
          <Textarea
            label="Ingredients *"
            rows={3}
            {...form.register('ingredients')}
            error={form.formState.errors.ingredients?.message}
          />
          <Textarea
            label="Usage Instructions *"
            rows={3}
            {...form.register('usage')}
            error={form.formState.errors.usage?.message}
          />
          <Textarea
            label="Safety Information *"
            rows={2}
            {...form.register('safetyInfo')}
            error={form.formState.errors.safetyInfo?.message}
          />
          <Input label="Additional Details (Optional)" {...form.register('additionalDetails')} />
        </div>

        {/* Product-Specific Certification */}
        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-sans flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" /> Product-Specific Certification
              </h2>
              <p className="text-xs text-text-secondary">
                Optional regulatory certification associated strictly with this product only.
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={certificate.enabled}
                onChange={(e) => setCertificate((c) => ({ ...c, enabled: e.target.checked }))}
                className="accent-primary h-4 w-4"
              />
              Visible on Storefront
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Certificate Title"
              placeholder="e.g. Approved Drug List"
              value={certificate.title}
              onChange={(e) => setCertificate((c) => ({ ...c, title: e.target.value }))}
            />
            <Input
              label="Issued / Reference Number"
              placeholder="e.g. AUS-1044 KA/FDA-AUS/APM-01-2025"
              value={certificate.number}
              onChange={(e) => setCertificate((c) => ({ ...c, number: e.target.value }))}
            />
            <Input
              label="Issuing Authority"
              placeholder="e.g. Government of Karnataka – FDA (AUS)"
              value={certificate.authority ?? ''}
              onChange={(e) => setCertificate((c) => ({ ...c, authority: e.target.value }))}
            />
            <Input
              label="Approval / Issue Date"
              placeholder="e.g. 26-11-2025"
              value={certificate.issueDate ?? ''}
              onChange={(e) => setCertificate((c) => ({ ...c, issueDate: e.target.value }))}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-gray-50 hover:bg-gray-100 text-xs font-medium cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              {certUploading
                ? 'Uploading…'
                : certificate.filePath
                  ? 'Replace Certificate File (PDF / Image)'
                  : 'Upload Certificate File (PDF / Image)'}
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={certUploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setCertUploading(true);
                  try {
                    const mediaSvc = getMediaService();
                    if (mediaSvc.uploadDetailed) {
                      const res = await mediaSvc.uploadDetailed(file, { folder: 'certificates' });
                      setCertificate((c) => ({
                        ...c,
                        filePath: res.path,
                        fileUrl: res.url,
                      }));
                    } else {
                      const url = await mediaSvc.upload(file, { folder: 'certificates' });
                      setCertificate((c) => ({ ...c, filePath: url, fileUrl: url }));
                    }
                    toast.success('Certificate file uploaded');
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Upload failed');
                  } finally {
                    setCertUploading(false);
                  }
                }}
              />
            </label>

            {certificate.fileUrl && (
              <a
                href={certificate.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Preview Uploaded Document
              </a>
            )}

            {(certificate.filePath || certificate.title || certificate.number) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setCertificate({
                    enabled: false,
                    title: '',
                    authority: '',
                    number: '',
                    issueDate: '',
                    filePath: null,
                    fileUrl: null,
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5 text-error mr-1" /> Remove Certificate
              </Button>
            )}
          </div>

          {certificate.enabled && certificate.title.trim() && certificate.number.trim() && (
            <div className="pt-2 border-t border-border">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-text-secondary mb-2">
                Storefront Badge Preview
              </span>
              <div className="inline-flex items-center flex-wrap gap-2 px-3 py-1.5 rounded-md bg-[#f3f6ed] border border-[#c6a15b]/65 text-xs text-[#102a1c]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#105b2f]" />
                <strong className="text-[#105b2f]">{certificate.title.trim()}</strong>
                <span className="font-mono text-[11px] bg-[#105b2f]/10 text-[#0e4b27] px-1.5 py-0.5 rounded">
                  {certificate.number.trim()}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3">
          <Button variant="outline" onClick={() => navigate('/admin/products')}>
            Cancel
          </Button>
          <Button type="submit" size="lg" loading={loading}>
            {isEdit ? 'Save Product Changes' : 'Create Product'}
          </Button>
        </div>
      </form>

      <Modal isOpen={previewOpen} onClose={() => setPreviewOpen(false)} title="Storefront Card Preview" size="sm">
        <div className="rounded-xl border border-border overflow-hidden bg-white">
          <div className="aspect-square">
            <ProductVisual
              image={desktopCardImage || syncedMedia.images[0]}
              name={watchedValues.name || 'Product Preview'}
              categoryId={watchedValues.categoryId}
            />
          </div>
          <div className="p-4 space-y-2">
            <h3 className="font-semibold text-base">{watchedValues.name || 'Product Name'}</h3>
            <p className="text-xs text-text-secondary">{watchedValues.shortDescription}</p>
            <PriceDisplay
              pricePaise={rupeesToPaise(Number(watchedValues.priceRupees || 0))}
              mrpPaise={rupeesToPaise(Number(watchedValues.mrpRupees || 0))}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};
