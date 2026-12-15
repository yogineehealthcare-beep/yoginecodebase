import { create } from 'zustand';
import { queryClient } from '../lib/queryClient';
import { getAdminAuthService, getAuthService } from '../services';
import type { Address, AdminUser, Customer } from '../types';
import { useCartStore } from './cartStore';
import { useWishlistStore } from './wishlistStore';

interface AuthState {
  customer: Customer | null;
  admin: AdminUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  adminSessionExpired: boolean;
  isLoading: boolean;
  isHydrated: boolean;
  isCustomerHydrated: boolean;
  isAdminHydrated: boolean;

  loginCustomer: (email: string, password: string) => Promise<Customer>;
  registerCustomer: (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    passwordConfirmation?: string;
  }) => Promise<Customer>;
  confirmGoogleLink: (password: string) => Promise<{ customer: Customer; redirect?: string }>;
  logoutCustomer: () => Promise<void>;
  loadCustomerProfile: () => Promise<void>;
  updateCustomerProfile: (data: Partial<Customer>) => Promise<Customer>;
  addAddress: (address: Omit<Address, 'id'>) => Promise<Customer>;
  updateAddress: (id: string, address: Partial<Address>) => Promise<Customer>;
  setDefaultAddress: (id: string) => Promise<Customer>;
  removeAddress: (id: string) => Promise<Customer>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;

  loginAdmin: (identifier: string, password: string) => Promise<AdminUser>;
  logoutAdmin: () => Promise<void>;
  loadAdminProfile: () => Promise<void>;
  clearAdminExpired: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  customer: null,
  admin: null,
  isAuthenticated: false,
  isAdmin: false,
  adminSessionExpired: false,
  isLoading: false,
  isHydrated: false,
  isCustomerHydrated: false,
  isAdminHydrated: false,

  loginCustomer: async (email, password) => {
    set({ isLoading: true });
    try {
      const customer = await getAuthService().login(email, password);
      set({ customer, isAuthenticated: true, isLoading: false, isHydrated: true, isCustomerHydrated: true });
      void useCartStore.getState().loadCart();
      void useWishlistStore.getState().loadWishlist();
      return customer;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  registerCustomer: async (data) => {
    set({ isLoading: true });
    try {
      const customer = await getAuthService().register(data);
      set({ customer, isAuthenticated: true, isLoading: false, isHydrated: true, isCustomerHydrated: true });
      void useCartStore.getState().loadCart();
      void useWishlistStore.getState().loadWishlist();
      return customer;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  confirmGoogleLink: async (password) => {
    set({ isLoading: true });
    try {
      const result = await getAuthService().confirmGoogleLink(password);
      set({ customer: result.customer, isAuthenticated: true, isLoading: false, isHydrated: true, isCustomerHydrated: true });
      void useCartStore.getState().loadCart();
      void useWishlistStore.getState().loadWishlist();
      return result;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  logoutCustomer: async () => {
    try {
      await getAuthService().logout();
    } finally {
      set({ customer: null, isAuthenticated: false });
      queryClient.removeQueries({ queryKey: ['orders'] });
      queryClient.removeQueries({ queryKey: ['order'] });
      queryClient.removeQueries({ queryKey: ['wishlist'] });
      queryClient.removeQueries({ queryKey: ['cart'] });
      useWishlistStore.setState({ productIds: [] });
      void useCartStore.getState().loadCart();
    }
  },

  loadCustomerProfile: async () => {
    try {
      const customer = await getAuthService().getProfile();
      set({ customer, isAuthenticated: Boolean(customer), isHydrated: true, isCustomerHydrated: true });
    } catch {
      set({ customer: null, isAuthenticated: false, isHydrated: true, isCustomerHydrated: true });
    }
  },

  updateCustomerProfile: async (data) => {
    set({ isLoading: true });
    try {
      const updated = await getAuthService().updateProfile(data);
      set({ customer: updated, isLoading: false });
      return updated;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  addAddress: async (address) => {
    const updated = await getAuthService().addAddress(address);
    if (updated) {
      set({ customer: updated });
    }
    return updated;
  },

  updateAddress: async (id, address) => {
    const updated = await getAuthService().updateAddress(id, address);
    if (updated) {
      set({ customer: updated });
    }
    return updated;
  },

  setDefaultAddress: async (id) => {
    const updated = await getAuthService().setDefaultAddress(id);
    if (updated) {
      set({ customer: updated });
    }
    return updated;
  },

  removeAddress: async (id) => {
    const updated = await getAuthService().removeAddress(id);
    if (updated) {
      set({ customer: updated });
    }
    return updated;
  },

  changePassword: async (oldPassword, newPassword) => {
    await getAuthService().changePassword(oldPassword, newPassword);
  },

  loginAdmin: async (identifier, password) => {
    set({ isLoading: true, adminSessionExpired: false });
    try {
      const admin = await getAdminAuthService().login(identifier, password);
      set({ admin, isAdmin: true, isLoading: false, isHydrated: true, isAdminHydrated: true });
      return admin;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  logoutAdmin: async () => {
    try {
      await getAdminAuthService().logout();
    } finally {
      set({ admin: null, isAdmin: false, adminSessionExpired: false });
      queryClient.removeQueries({ queryKey: ['admin'] });
    }
  },

  loadAdminProfile: async () => {
    const authService = getAdminAuthService();
    try {
      if (authService.isSessionExpired()) {
        set({ admin: null, isAdmin: false, adminSessionExpired: true, isHydrated: true, isAdminHydrated: true });
        return;
      }
      const admin = await authService.getProfile();
      set({ admin, isAdmin: Boolean(admin), adminSessionExpired: false, isHydrated: true, isAdminHydrated: true });
    } catch {
      set({ admin: null, isAdmin: false, isHydrated: true, isAdminHydrated: true });
    }
  },

  clearAdminExpired: () => set({ adminSessionExpired: false }),
}));
