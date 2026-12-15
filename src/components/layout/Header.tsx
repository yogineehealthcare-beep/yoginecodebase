import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, Heart, LogOut, Menu, Package, Search, ShoppingBag, User, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAnnouncements, useSettings } from '../../hooks';
import { useAuthStore, useCartStore } from '../../stores';

/**
 * Two-tier Storefront Top Header for Yoginee Healthcare.
 */
export const Header: React.FC = () => {
  const navigate = useNavigate();
  const { data: announcements = [] } = useAnnouncements();
  const { data: settings } = useSettings();
  const itemCount = useCartStore((s) => s.itemCount);
  const isLoading = useCartStore((s) => s.isLoading);
  const { customer, isAuthenticated, logoutCustomer } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const announcementText =
    announcements[0]?.text || 'Rooted in Ayurveda. Crafted for your everyday.';
  const showAnnouncement = settings?.announcementEnabled ?? true;
  const navCfg = settings?.cmsConfig?.navigation;
  const rawBrandText = navCfg?.brandText?.trim();
  const brandText =
    !rawBrandText || /^yoginee\s+haircare$/i.test(rawBrandText)
      ? 'Yoginee Healthcare'
      : rawBrandText;
  const searchPlaceholder =
    navCfg?.searchPlaceholder?.trim() || 'Type a product name, e.g. Bhringa Oil.';
  const homeLabel = navCfg?.homeLabel?.trim() || 'HOME';
  const allProductsLabel = navCfg?.allProductsLabel?.trim() || 'YOGINEE HAIR OIL';
  const contactUsLabel = navCfg?.contactUsLabel?.trim() || 'CONTACT US';

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    closeMenu();
    if (q) {
      navigate(`/search?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/shop');
    }
  };

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    setMenuOpen(false);
    await logoutCustomer();
    toast.success('Signed out successfully.');
    navigate('/', { replace: true });
  };

  return (
    <>
      {showAnnouncement && <div className="announcement">{announcementText}</div>}
      <header className="site-header mb-topbar-wrapper">
        {/* Top Utility Bar */}
        <div className="mb-topbar-main">
          <div className="mb-topbar-left">
            <Link className="brand mb-brand-logo" to="/" onClick={closeMenu} aria-label="Yoginee Healthcare Home">
              <img
                src="/assets/branding/shri-shailam-logo.png"
                alt="Shri Shailam"
                className="mb-logo-img"
              />
              <span className="mb-brand-text">{brandText}</span>
            </Link>

            <form className="mb-search-form mb-search-desktop" onSubmit={handleSearchSubmit} role="search">
              <Search size={17} className="mb-search-icon" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="Search products"
                className="mb-search-input"
              />
            </form>
          </div>

          <div className="header-actions mb-header-actions">
            <Link to="/wishlist" aria-label="Wishlist" className="mb-icon-btn">
              <Heart size={20} />
            </Link>

            <Link to="/cart" className="bag mb-bag-btn" aria-label="Shopping bag">
              <ShoppingBag size={22} strokeWidth={1.75} />
              <span className="mb-bag-count">{isLoading && itemCount === 0 ? '0' : itemCount}</span>
            </Link>

            {isAuthenticated && customer ? (
              <div className="relative flex items-center" ref={accountMenuRef}>
                <button
                  type="button"
                  aria-label="Customer account menu"
                  aria-expanded={accountMenuOpen}
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  className="mb-login-btn"
                >
                  <User size={15} />
                  <span>{customer.name.split(' ')[0]}</span>
                  <ChevronDown size={14} />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-[calc(100%+10px)] w-56 bg-white border border-[#e5e7eb] rounded-md shadow-lg py-2 z-50 text-[13px] text-[#1d1916]"
                  >
                    <div className="px-4 py-2 border-b border-[#eef0f4]">
                      <p className="font-semibold truncate">{customer.name}</p>
                      <p className="text-[11px] text-[#6b7280] truncate">{customer.email}</p>
                    </div>
                    <Link
                      to="/account"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2 hover:bg-[#f3f4f6]"
                    >
                      <User size={14} /> My Account
                    </Link>
                    <Link
                      to="/account/orders"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2 hover:bg-[#f3f4f6]"
                    >
                      <Package size={14} /> My Orders
                    </Link>
                    <Link
                      to="/wishlist"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2 hover:bg-[#f3f4f6]"
                    >
                      <Heart size={14} /> Wishlist
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="w-full flex items-center gap-2 px-4 py-2 text-left text-[#b91c1c] hover:bg-[#fef2f2] border-t border-[#eef0f4] mt-1 cursor-pointer"
                    >
                      <LogOut size={14} /> Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link to="/login" className="mb-login-btn" aria-label="Login or Sign Up">
                Login/Sign Up
              </Link>
            )}

            <button
              type="button"
              className="mobile-toggle"
              aria-expanded={menuOpen}
              aria-label="Toggle navigation"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X /> : <Menu />}
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="mb-search-mobile-wrap">
          <form className="mb-search-form" onSubmit={handleSearchSubmit} role="search">
            <Search size={16} className="mb-search-icon" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Search products"
              className="mb-search-input"
            />
          </form>
        </div>

        {/* Secondary Centered Single-Product Navigation Bar */}
        <nav className="desktop-nav mb-subnav" aria-label="Primary navigation">
          <NavLink to="/" end>
            {homeLabel}
          </NavLink>
          <NavLink to="/shop">
            {allProductsLabel}
          </NavLink>
          <a href="/#doctor-profile">DOCTOR</a>
          <a href="/#potent-botanicals">INGREDIENTS</a>
          <a href="/#dosage-how-to-use">DOSAGE</a>
          <a href="/#reviews">REVIEWS</a>
          <NavLink to="/contact">{contactUsLabel}</NavLink>
        </nav>

        {menuOpen && (
          <nav className="mobile-nav">
            <Link onClick={closeMenu} to="/">
              Home
            </Link>
            <Link onClick={closeMenu} to="/shop">
              Yoginee Bhringa Hair Oil
            </Link>
            <a onClick={closeMenu} href="/#doctor-profile">
              Doctor Profile
            </a>
            <a onClick={closeMenu} href="/#potent-botanicals">
              Ingredients
            </a>
            <a onClick={closeMenu} href="/#dosage-how-to-use">
              Dosage &amp; Benefits
            </a>
            <a onClick={closeMenu} href="/#reviews">
              Reviews
            </a>
            <Link onClick={closeMenu} to="/contact">
              Contact Us
            </Link>
            {isAuthenticated && customer ? (
              <>
                <Link onClick={closeMenu} to="/account">
                  My Account
                </Link>
                <Link onClick={closeMenu} to="/account/orders">
                  My Orders
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="text-left text-[#8b2f24]"
                >
                  Sign out ({customer.name.split(' ')[0]})
                </button>
              </>
            ) : (
              <Link onClick={closeMenu} to="/login">
                Login / Sign Up
              </Link>
            )}
          </nav>
        )}
      </header>
    </>
  );
};
