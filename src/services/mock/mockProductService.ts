import type { PaginatedResponse, Product } from '../../types';
import { calcDiscountPercent, delay, generateId, slugify, syncProductMediaPayload } from '../../utils';
import type { IAdminProductService, ProductFilters } from '../contracts';
import { logAdminActivity } from './mockActivityLog';
import { seedProducts } from './seedData';
import { broadcastChange, getStored, setStored } from './storage';

const KEY = 'products';

function loadProducts(): Product[] {
  return getStored<Product[]>(KEY, seedProducts);
}

function saveProducts(products: Product[]): void {
  setStored(KEY, products);
  broadcastChange('products');
}

function applyFilters(list: Product[], filters: ProductFilters = {}, includeHidden = false): Product[] {
  let result = [...list];
  if (!includeHidden) {
    result = result.filter((p) => p.status === 'published' && !p.name.includes('[Demo Placeholder]'));
  } else if (filters.status) {
    result = result.filter((p) => p.status === filters.status);
  }

  if (filters.categoryId) {
    result = result.filter((p) => p.categoryId === filters.categoryId);
  }
  if (filters.search) {
    const q = filters.search.trim().toLowerCase();
    result = result.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.ingredients.toLowerCase().includes(q),
    );
  }
  if (typeof filters.minPrice === 'number') {
    result = result.filter((p) => p.pricePaise >= filters.minPrice!);
  }
  if (typeof filters.maxPrice === 'number') {
    result = result.filter((p) => p.pricePaise <= filters.maxPrice!);
  }
  if (filters.inStock) {
    result = result.filter((p) => p.stock > 0);
  }
  if (filters.hasDiscount) {
    result = result.filter((p) => calcDiscountPercent(p.mrpPaise, p.pricePaise) > 0);
  }

  switch (filters.sort) {
    case 'price_asc':
      result.sort((a, b) => a.pricePaise - b.pricePaise);
      break;
    case 'price_desc':
      result.sort((a, b) => b.pricePaise - a.pricePaise);
      break;
    case 'newest':
      result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case 'popular':
      result.sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller));
      break;
    default:
      result.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  }
  return result;
}

function paginate<T>(items: T[], page = 1, perPage = 12): PaginatedResponse<T> {
  const total = items.length;
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const safePage = Math.min(Math.max(1, page), lastPage);
  const start = (safePage - 1) * perPage;
  return {
    data: items.slice(start, start + perPage),
    meta: {
      currentPage: safePage,
      lastPage,
      perPage,
      total,
    },
  };
}

export class MockProductService implements IAdminProductService {
  private readonly includeHidden: boolean;

  constructor(includeHidden = false) {
    this.includeHidden = includeHidden;
  }

  async getAll(filters: ProductFilters = {}): Promise<PaginatedResponse<Product>> {
    await delay(150);
    const filtered = applyFilters(loadProducts(), filters, this.includeHidden);
    return paginate(filtered, filters.page ?? 1, filters.perPage ?? 12);
  }

  async getBySlug(slug: string): Promise<Product | null> {
    await delay(120);
    const all = loadProducts();
    const found = all.find((p) => p.slug === slug);
    if (!found) return null;
    if (!this.includeHidden && found.status !== 'published') return null;
    return found;
  }

  async getById(id: string): Promise<Product | null> {
    await delay(100);
    return loadProducts().find((p) => p.id === id) ?? null;
  }

  async getFeatured(): Promise<Product[]> {
    await delay(120);
    return loadProducts().filter((p) => p.status === 'published' && p.isFeatured);
  }

  async getBestSellers(): Promise<Product[]> {
    await delay(120);
    return loadProducts().filter((p) => p.status === 'published' && p.isBestSeller);
  }

  async getNewArrivals(): Promise<Product[]> {
    await delay(120);
    return loadProducts()
      .filter((p) => p.status === 'published')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);
  }

  async getRelated(productId: string): Promise<Product[]> {
    await delay(100);
    const all = loadProducts().filter((p) => p.status === 'published');
    const target = all.find((p) => p.id === productId);
    if (!target) return all.slice(0, 4);
    const sameCategory = all.filter((p) => p.id !== productId && p.categoryId === target.categoryId);
    const others = all.filter((p) => p.id !== productId && p.categoryId !== target.categoryId);
    return [...sameCategory, ...others].slice(0, 4);
  }

  async search(query: string): Promise<Product[]> {
    await delay(120);
    if (!query.trim()) return [];
    return applyFilters(loadProducts(), { search: query }, false).slice(0, 8);
  }

  async create(data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<Product> {
    await delay(200);
    const all = loadProducts();
    const now = new Date().toISOString();
    const baseSlug = slugify(data.slug || data.name);
    const uniqueSlug = all.some((p) => p.slug === baseSlug) ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const syncedMedia =
      data.mediaItems && data.mediaItems.length > 0
        ? syncProductMediaPayload(data.mediaItems)
        : undefined;

    const product: Product = {
      ...data,
      ...(syncedMedia ?? {}),
      id: `prod-${generateId().slice(0, 8)}`,
      slug: uniqueSlug,
      createdAt: now,
      updatedAt: now,
    };
    saveProducts([product, ...all]);
    logAdminActivity('Product Created', `Added "${product.name}" (${product.sku})`);
    return product;
  }

  async update(id: string, data: Partial<Product>): Promise<Product> {
    await delay(200);
    const all = loadProducts();
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Product not found');
    const syncedMedia =
      data.mediaItems && data.mediaItems.length > 0
        ? syncProductMediaPayload(data.mediaItems)
        : undefined;
    const updated: Product = {
      ...all[idx],
      ...data,
      ...(syncedMedia ?? {}),
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    saveProducts(all);
    logAdminActivity('Product Updated', `Updated "${updated.name}"`);
    return updated;
  }

  async delete(id: string): Promise<void> {
    await delay(200);
    const all = loadProducts();
    const target = all.find((p) => p.id === id);
    saveProducts(all.filter((p) => p.id !== id));
    if (target) logAdminActivity('Product Deleted', `Removed "${target.name}"`);
  }

  async updateStock(id: string, stock: number): Promise<Product> {
    return this.update(id, { stock: Math.max(0, stock) });
  }

  async toggleVisibility(id: string): Promise<Product> {
    const all = loadProducts();
    const target = all.find((p) => p.id === id);
    if (!target) throw new Error('Product not found');
    const nextStatus = target.status === 'published' ? 'draft' : 'published';
    return this.update(id, { status: nextStatus });
  }
}
