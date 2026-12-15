import type { IAdminCertificateService, ICertificateService } from '../contracts';
import type { Certificate } from '../../types';
import { getStored, setStored } from './storage';

const STORAGE_KEY = 'certificates';

function readCertificates(): Certificate[] {
  return getStored<Certificate[]>(STORAGE_KEY, []);
}

export class MockCertificateService implements ICertificateService, IAdminCertificateService {
  async getPublished(): Promise<Certificate[]> {
    return readCertificates()
      .filter((c) => c.isPublished)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async getAll(): Promise<Certificate[]> {
    return [...readCertificates()].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async create(data: Omit<Certificate, 'id' | 'createdAt' | 'updatedAt'>): Promise<Certificate> {
    const items = readCertificates();
    const now = new Date().toISOString();
    const created: Certificate = {
      ...data,
      id: `cert-${Date.now()}`,
      sortOrder: data.sortOrder || items.length + 1,
      createdAt: now,
      updatedAt: now,
    };
    setStored(STORAGE_KEY, [...items, created]);
    return created;
  }

  async update(id: string, data: Partial<Certificate>): Promise<Certificate> {
    const items = readCertificates();
    const idx = items.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Certificate not found');
    const updated: Certificate = { ...items[idx], ...data, updatedAt: new Date().toISOString() };
    items[idx] = updated;
    setStored(STORAGE_KEY, items);
    return updated;
  }

  async delete(id: string): Promise<void> {
    setStored(
      STORAGE_KEY,
      readCertificates().filter((c) => c.id !== id),
    );
  }

  async reorder(ids: string[]): Promise<void> {
    const items = readCertificates();
    const reordered = items.map((c) => {
      const idx = ids.indexOf(c.id);
      return idx !== -1 ? { ...c, sortOrder: idx + 1 } : c;
    });
    setStored(STORAGE_KEY, reordered);
  }
}
