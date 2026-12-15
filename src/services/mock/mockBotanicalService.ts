import type { IAdminBotanicalService, IBotanicalService } from '../contracts';
import type { BotanicalIngredient } from '../../types';
import { getStored, setStored } from './storage';

const STORAGE_KEY = 'botanicals';

const SEED_BOTANICALS: BotanicalIngredient[] = [
  { id: 'bot-1', name: 'Bhringaraja', scientificName: 'Eclipta alba', partUsed: 'Whole plant Churna', quantity: '2.0 mg', tagline: 'Whole plant Churna · 2.0 mg', description: 'Primary Ayurvedic botanical infusion traditionally valued for daily scalp nourishment.', sortOrder: 1, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-2', name: 'Brahmi', scientificName: 'Bacopa monnieri', partUsed: 'Whole plant Churna', quantity: '1.0 mg', tagline: 'Whole plant Churna · 1.0 mg', description: 'Classic soothing herb included in traditional hair oils to cool and calm the scalp.', sortOrder: 2, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-3', name: 'Yashtimadhu', scientificName: 'Glycyrrhiza glabra', partUsed: 'Stem and root Churna', quantity: '0.5 mg', tagline: 'Stem and root Churna · 0.5 mg', description: 'Aromatic sweet root botanical blended to keep the oil mild and conditioning.', sortOrder: 3, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-4', name: 'Amalaki', scientificName: 'Emblica officinalis', partUsed: 'Fruit Churna', quantity: '1.0 mg', tagline: 'Fruit Churna · 1.0 mg', description: 'Indian gooseberry fruit churna traditionally used for natural hair softness and lustre.', sortOrder: 4, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-5', name: 'Haritaki', scientificName: 'Terminalia chebula', partUsed: 'Fruit churna', quantity: '0.1 mg', tagline: 'Fruit churna · 0.1 mg', description: 'Classical Triphala fruit extract aiding gentle scalp conditioning and care.', sortOrder: 5, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-6', name: 'Vibhitaki', scientificName: 'Terminalia belerica', partUsed: 'Fruit churna', quantity: '0.1 mg', tagline: 'Fruit churna · 0.1 mg', description: 'Complementary Triphala botanical included to support balanced hair texture.', sortOrder: 6, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-7', name: 'Mustha', scientificName: 'Cyperus rotundus', partUsed: 'Rhizome Churna', quantity: '0.1 mg', tagline: 'Rhizome Churna · 0.1 mg', description: 'Fragrant aromatic rhizome traditionally used to keep herbal oil blends fresh.', sortOrder: 7, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-8', name: 'Usheera', scientificName: 'Vetiveria zizanioides', partUsed: 'Root churna', quantity: '0.1 mg', tagline: 'Root churna · 0.1 mg', description: 'Cooling vetiver root offering an earthy aroma and soothing scalp comfort.', sortOrder: 8, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-9', name: 'Thila Taila', scientificName: 'Sesamum indicum', partUsed: 'Seed Oil', quantity: '5.0 ml', tagline: 'Seed Oil · 5.0 ml', description: 'Warming sesame seed base oil carrying herbal extracts to the scalp roots.', sortOrder: 9, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  { id: 'bot-10', name: 'Narikela Taila', scientificName: 'Coccus nucifera', partUsed: 'Kernel Oil', quantity: '5.0 ml', tagline: 'Kernel Oil · 5.0 ml', description: 'Pure coconut kernel oil base leaving strands soft and naturally conditioned.', sortOrder: 10, isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
];

function readBotanicals(): BotanicalIngredient[] {
  return getStored<BotanicalIngredient[]>(STORAGE_KEY, SEED_BOTANICALS);
}

export class MockBotanicalService implements IBotanicalService, IAdminBotanicalService {
  async getActive(): Promise<BotanicalIngredient[]> {
    return readBotanicals()
      .filter((b) => b.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async getAll(): Promise<BotanicalIngredient[]> {
    return [...readBotanicals()].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async create(
    data: Omit<BotanicalIngredient, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<BotanicalIngredient> {
    const items = readBotanicals();
    const now = new Date().toISOString();
    const created: BotanicalIngredient = {
      ...data,
      id: `bot-${Date.now()}`,
      sortOrder: data.sortOrder || items.length + 1,
      createdAt: now,
      updatedAt: now,
    };
    setStored(STORAGE_KEY, [...items, created]);
    return created;
  }

  async update(id: string, data: Partial<BotanicalIngredient>): Promise<BotanicalIngredient> {
    const items = readBotanicals();
    const idx = items.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error('Botanical ingredient not found');
    const updated: BotanicalIngredient = {
      ...items[idx],
      ...data,
      updatedAt: new Date().toISOString(),
    };
    items[idx] = updated;
    setStored(STORAGE_KEY, items);
    return updated;
  }

  async delete(id: string): Promise<void> {
    setStored(
      STORAGE_KEY,
      readBotanicals().filter((b) => b.id !== id),
    );
  }

  async reorder(ids: string[]): Promise<void> {
    const items = readBotanicals();
    const reordered = items.map((b) => {
      const idx = ids.indexOf(b.id);
      return idx !== -1 ? { ...b, sortOrder: idx + 1 } : b;
    });
    setStored(STORAGE_KEY, reordered);
  }
}
