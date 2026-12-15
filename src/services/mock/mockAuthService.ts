import { env } from '../../config';
import type { Address, AdminUser, Customer } from '../../types';
import { delay, generateId } from '../../utils';
import type { IAdminAuthService, IAuthService } from '../contracts';
import { seedCustomers } from './seedData';
import { getStored, removeStored, setStored } from './storage';

const CUSTOMER_KEY = 'auth_customer';
const CUSTOMERS_LIST_KEY = 'customers';
const ADMIN_SESSION_KEY = 'yh_demo_admin_session';

interface DemoAdminSession {
  user: AdminUser;
  expiresAt: number;
}

export class MockAuthService implements IAuthService {
  async login(email: string, password: string): Promise<Customer> {
    await delay(200);
    if (!env.isDev) {
      throw new Error('Demonstration authentication is disabled outside development mode.');
    }
    if (!email.trim() || password.length < 4) {
      throw new Error('Please enter a valid email and password.');
    }

    const customers = getStored<Customer[]>(CUSTOMERS_LIST_KEY, seedCustomers);
    let found = customers.find((c) => c.email.toLowerCase() === email.trim().toLowerCase());
    if (!found) {
      // Allow demo login with demo password
      if (password !== 'demo123') {
        throw new Error('Invalid credentials. For demo login use demo@yogineehealthcare.com / demo123.');
      }
      found = customers[0];
    } else if (password !== 'demo123') {
      throw new Error('Invalid password. For demonstration login use password: demo123.');
    }

    setStored(CUSTOMER_KEY, found);
    return found;
  }

  async register(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<Customer> {
    await delay(220);
    if (!env.isDev) {
      throw new Error('Demonstration registration is disabled outside development mode.');
    }
    const customers = getStored<Customer[]>(CUSTOMERS_LIST_KEY, seedCustomers);
    if (customers.some((c) => c.email.toLowerCase() === data.email.trim().toLowerCase())) {
      throw new Error('An account with this email already exists.');
    }
    const now = new Date().toISOString();
    const customer: Customer = {
      id: `cust-${generateId().slice(0, 8)}`,
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone.trim(),
      addresses: [],
      createdAt: now,
      updatedAt: now,
    };
    setStored(CUSTOMERS_LIST_KEY, [customer, ...customers]);
    setStored(CUSTOMER_KEY, customer);
    return customer;
  }

  async logout(): Promise<void> {
    await delay(100);
    removeStored(CUSTOMER_KEY);
  }

  async getProfile(): Promise<Customer | null> {
    return getStored<Customer | null>(CUSTOMER_KEY, null);
  }

  async updateProfile(data: Partial<Customer>): Promise<Customer> {
    await delay(180);
    const current = getStored<Customer | null>(CUSTOMER_KEY, null);
    if (!current) throw new Error('Not logged in.');
    const updated: Customer = {
      ...current,
      ...data,
      updatedAt: new Date().toISOString(),
    };
    setStored(CUSTOMER_KEY, updated);

    const customers = getStored<Customer[]>(CUSTOMERS_LIST_KEY, seedCustomers);
    const idx = customers.findIndex((c) => c.id === updated.id);
    if (idx >= 0) {
      customers[idx] = updated;
      setStored(CUSTOMERS_LIST_KEY, customers);
    }
    return updated;
  }

  async addAddress(address: Omit<Address, 'id'>): Promise<Customer> {
    const current = getStored<Customer | null>(CUSTOMER_KEY, null);
    if (!current) throw new Error('Not logged in.');
    const shouldDefault = Boolean(address.isDefault ?? current.addresses.length === 0);
    const existing = current.addresses.map((a) => (shouldDefault ? { ...a, isDefault: false } : a));
    const created: Address = {
      ...address,
      id: `addr-${generateId().slice(0, 6)}`,
      label: address.label?.trim() || (address.addressType ? address.addressType[0].toUpperCase() + address.addressType.slice(1) : 'Home'),
      addressType: address.addressType ?? 'home',
      isDefault: shouldDefault,
    };
    return this.updateProfile({ addresses: [...existing, created] });
  }

  async updateAddress(id: string, patch: Partial<Address>): Promise<Customer> {
    const current = getStored<Customer | null>(CUSTOMER_KEY, null);
    if (!current) throw new Error('Not logged in.');
    const next = current.addresses.map((a) => {
      if (a.id === id) {
        return { ...a, ...patch };
      }
      return patch.isDefault ? { ...a, isDefault: false } : a;
    });
    return this.updateProfile({ addresses: next });
  }

  async setDefaultAddress(id: string): Promise<Customer> {
    const current = getStored<Customer | null>(CUSTOMER_KEY, null);
    if (!current) throw new Error('Not logged in.');
    const next = current.addresses.map((a) => ({ ...a, isDefault: a.id === id }));
    return this.updateProfile({ addresses: next });
  }

  async removeAddress(id: string): Promise<Customer> {
    const current = getStored<Customer | null>(CUSTOMER_KEY, null);
    if (!current) throw new Error('Not logged in.');
    const removed = current.addresses.find((a) => a.id === id);
    const remaining = current.addresses.filter((a) => a.id !== id);
    if (removed?.isDefault && remaining.length > 0) {
      remaining[0] = { ...remaining[0], isDefault: true };
    }
    return this.updateProfile({ addresses: remaining });
  }

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await delay(180);
    if (!oldPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    // Demo mode acknowledges change without storing plaintext passwords
  }

  async getGoogleStatus(): Promise<{ configured: boolean }> {
    return { configured: false };
  }

  async getPendingGoogleLink(): Promise<{ pending: boolean; email?: string }> {
    return { pending: false };
  }

  async confirmGoogleLink(): Promise<{ customer: Customer; redirect?: string }> {
    throw new Error('Google OAuth requires Laravel API mode.');
  }

  async cancelGoogleLink(): Promise<void> {
    // No-op in mock mode
  }
}

/**
 * DEVELOPMENT-ONLY Admin Authentication Service.
 * Production authentication MUST use Laravel server-side sessions with HttpOnly cookies,
 * CSRF protection, rate limiting, and backend role checks.
 */
export class MockAdminAuthService implements IAdminAuthService {
  async login(identifier: string, password: string): Promise<AdminUser> {
    await delay(250);
    if (!env.isDev) {
      throw new Error('Development admin login is disabled in production.');
    }

    const cleanId = identifier.trim().toLowerCase();
    // Demo validation via env or explicit demo check without persisting password
    const validDemoEmail = cleanId === 'admin@yoginee.com' || cleanId === 'admin';
    const validDemoPass = password === 'admin123';

    if (!validDemoEmail || !validDemoPass) {
      throw new Error('Invalid administrator credentials.');
    }

    const admin: AdminUser = {
      id: 'admin-1',
      name: 'Store Administrator',
      email: 'admin@yoginee.com',
      role: 'superadmin',
    };

    const session: DemoAdminSession = {
      user: admin,
      expiresAt: Date.now() + 4 * 60 * 60 * 1000, // 4-hour demo session
    };
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
    return admin;
  }

  async logout(): Promise<void> {
    await delay(100);
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  }

  async getProfile(): Promise<AdminUser | null> {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DemoAdminSession;
      if (Date.now() > parsed.expiresAt) {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
        return null;
      }
      return parsed.user;
    } catch {
      return null;
    }
  }

  isSessionExpired(): boolean {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as DemoAdminSession;
      return Date.now() > parsed.expiresAt;
    } catch {
      return true;
    }
  }
}
