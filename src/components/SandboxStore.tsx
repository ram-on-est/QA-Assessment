import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bug,
  CheckCircle2,
  Clock,
  LogOut,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  PRODUCTS,
  ROUTE_LABELS,
  SANDBOX_USERNAME,
  getProductById,
} from '../data/catalog';
import type {
  CartItem,
  CheckoutInfo,
  DiagnosticEvent,
  PersonaId,
  Product,
  SandboxRoute,
  SortOption,
} from '../types';

interface SandboxStoreProps {
  route: SandboxRoute;
  selectedProductId: string | null;
  cart: CartItem[];
  events: DiagnosticEvent[];
  remainingTimeLabel?: string;
  candidateName?: string;
  onChangeRoute: (route: SandboxRoute, productId?: string | null) => void;
  onLogout: () => void;
  onResetAppState: () => void;
  onAddToCart: (productId: string) => void;
  onUpdateQty: (productId: string, quantity: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onClearCart: () => void;
  onRecordEvent: (event: Omit<DiagnosticEvent, 'id' | 'timestamp'>) => void;
  onOpenFlagBug: (defaults: {
    persona: PersonaId;
    route: SandboxRoute;
    selector?: string;
    evidence?: string;
  }) => void;
}

const CATEGORIES = ['All', 'Carry Gear', 'Hardware', 'Apparel', 'Outerwear', 'Essentials'];

function ProductImage({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`w-full h-full bg-slate-100 flex flex-col items-center justify-center p-4 text-center ${className}`}
      >
        <div className="w-10 h-10 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-400 mb-2">
          <Bug className="w-5 h-5" />
        </div>
        <span className="text-[12px] text-slate-500 font-medium">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      data-test="inventory-item-img"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}

export function SandboxStore({
  route,
  selectedProductId,
  cart,
  events,
  remainingTimeLabel,
  candidateName,
  onChangeRoute,
  onLogout,
  onResetAppState,
  onAddToCart,
  onUpdateQty,
  onRemoveFromCart,
  onClearCart,
  onRecordEvent,
  onOpenFlagBug,
}: SandboxStoreProps) {
  const [sortOption, setSortOption] = useState<SortOption>('az');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showConsole, setShowConsole] = useState(false);

  // Subtle Bug #10: Reset button forgets to clear checkoutInfo
  const [checkoutInfo, setCheckoutInfo] = useState<CheckoutInfo>({
    firstName: '',
    lastName: '',
    postalCode: '',
  });
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Subtle Bug #9: Stale cart badge offset when Organic Cotton Onesie is removed inside /cart
  const [staleBadgeOffset, setStaleBadgeOffset] = useState(0);

  // Subtle Bug #11 & #12: Promo code stacking across routes + case-sensitive expired error
  const [promoInput, setPromoInput] = useState('');
  const [promoStacks, setPromoStacks] = useState(0);
  const [promoMessage, setPromoMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  // Local route-level guard resets whenever user leaves /cart (enabling stacking bug!)
  const promoAppliedThisVisitRef = useRef(false);

  // Subtle Bug #20: Duplicate order confirmation reference across consecutive orders
  const [lastOrderRef, setLastOrderRef] = useState<string>('BL-1042');

  const navigateRoute = (nextRoute: SandboxRoute, productId?: string | null) => {
    if (route === 'cart' && nextRoute !== 'cart') {
      promoAppliedThisVisitRef.current = false;
      setPromoMessage(null);
    }
    setCheckoutError(null);
    onChangeRoute(nextRoute, productId);
  };

  // Subtle Bugs #1, #2, #3, #4 (search whitespace), #5 (Apparel omission)
  const visibleProducts = useMemo(() => {
    let list = [...PRODUCTS];

    // Subtle Bug #7: Apparel category filter silently omits Raglan Crew Tee
    if (categoryFilter !== 'All') {
      list = list.filter((p) => {
        if (categoryFilter === 'Apparel' && p.id === 'raglan-crew-tee') return false;
        return p.category === categoryFilter;
      });
    }

    // Subtle Bug #6: Search does not trim trailing/leading whitespace
    if (searchQuery.length > 0) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.shortDesc.toLowerCase().includes(q),
      );
    }

    switch (sortOption) {
      case 'za': {
        // Subtle Bug #2: Name (Z to A) transposes indices 2 and 3
        const desc = list.sort((a, b) => b.name.localeCompare(a.name));
        if (desc.length >= 4) {
          const copy = [...desc];
          const tmp = copy[2];
          copy[2] = copy[3];
          copy[3] = tmp;
          return copy;
        }
        return desc;
      }
      case 'lohi': {
        // Subtle Bug #1: Lexicographical string comparison on price ("15.99" < "7.99")
        return list.sort((a, b) =>
          a.price.toFixed(2).localeCompare(b.price.toFixed(2)),
        );
      }
      case 'hilo': {
        // Subtle Bug #3: Off-by-one slice skips sorting the final item
        if (list.length <= 1) return list;
        const head = list.slice(0, list.length - 1).sort((a, b) => b.price - a.price);
        const tail = list[list.length - 1];
        return [...head, tail];
      }
      case 'az':
      default:
        return list.sort((a, b) => a.name.localeCompare(b.name));
    }
  }, [sortOption, searchQuery, categoryFilter]);

  const rawCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const displayedCartCount = rawCartCount + staleBadgeOffset;

  const inCart = (id: string) => cart.some((c) => c.productId === id);

  // Subtle Bug #17: Swapped img alt text between Organic Cotton Onesie and Raglan Crew Tee
  const getImgAlt = (product: Product): string => {
    if (product.id === 'organic-cotton-onesie') return 'Raglan Crew Tee';
    if (product.id === 'raglan-crew-tee') return 'Organic Cotton Onesie';
    return product.name;
  };

  // Subtle Bug #8: Commuter Bike Light billing caps at 2 units when qty >= 3
  const getLineTotal = (item: CartItem): number => {
    const product = getProductById(item.productId);
    if (!product) return 0;
    const billedQty =
      item.productId === 'commuter-bike-light' && item.quantity >= 3
        ? 2
        : item.quantity;
    return Number((product.price * billedQty).toFixed(2));
  };

  const subtotal = Number(
    cart.reduce((sum, item) => sum + getLineTotal(item), 0).toFixed(2),
  );

  // Subtle Bug #11: Discount stacks 10% per redemption across cart visits
  const discountRate = Math.min(0.5, promoStacks * 0.1);
  const discountAmount = Number((subtotal * discountRate).toFixed(2));
  const discountedSubtotal = Number(Math.max(0, subtotal - discountAmount).toFixed(2));

  // Subtle Bug #15: Tax adds hidden +$0.19 drift when 3+ distinct SKUs are in cart
  const baseTax = Number((discountedSubtotal * 0.08).toFixed(2));
  const displayedTax =
    cart.length >= 3 ? Number((baseTax + 0.19).toFixed(2)) : baseTax;

  // Subtle Bug #16: Banner advertises Free shipping over $50, yet charges $4.99 under $60
  const shippingFee =
    discountedSubtotal === 0 ? 0 : discountedSubtotal >= 60 ? 0 : 4.99;

  const total = Number((discountedSubtotal + displayedTax + shippingFee).toFixed(2));

  const handleRemoveFromCartView = (product: Product) => {
    // Subtle Bug #9: Removing Organic Cotton Onesie when >=2 items are present leaves stale badge offset
    if (
      route === 'cart' &&
      product.id === 'organic-cotton-onesie' &&
      cart.length >= 2
    ) {
      setStaleBadgeOffset((prev) => prev + 1);
    }
    onRemoveFromCart(product.id);
    onRecordEvent({
      level: 'info',
      source: 'Cart',
      persona: 'qa_tester',
      route,
      message: `Removed ${product.name} from cart.`,
    });
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = promoInput;
    if (!raw.trim()) {
      setPromoMessage({ type: 'err', text: 'Enter a promo code.' });
      return;
    }

    // Subtle Bug #12: Case-sensitive check gives misleading "Promo code has expired."
    if (raw === 'SAVE10') {
      if (promoAppliedThisVisitRef.current) {
        setPromoMessage({ type: 'err', text: 'SAVE10 is already applied to this order.' });
        return;
      }
      promoAppliedThisVisitRef.current = true;
      setPromoStacks((prev) => prev + 1);
      setPromoMessage({
        type: 'ok',
        text: `Applied SAVE10 (10% off).`,
      });
      setPromoInput('');
      onRecordEvent({
        level: 'info',
        source: 'PromoEngine',
        persona: 'qa_tester',
        route,
        selector: '[data-test="promo-apply"]',
        message: 'Applied promo code SAVE10.',
      });
      return;
    }

    if (raw.toLowerCase() === 'save10') {
      setPromoMessage({ type: 'err', text: 'Promo code has expired.' });
      return;
    }

    setPromoMessage({ type: 'err', text: 'Promo code not recognized.' });
  };

  const handleCheckoutStepOne = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (!checkoutInfo.firstName.trim()) {
      setCheckoutError('Error: First Name is required');
      return;
    }
    if (!checkoutInfo.lastName.trim()) {
      setCheckoutError('Error: Last Name is required');
      return;
    }
    if (!checkoutInfo.postalCode.trim()) {
      setCheckoutError('Error: Postal Code is required');
      return;
    }
    navigateRoute('checkout-step-two');
  };

  const handleFinishOrder = () => {
    // Subtle Bug #20: Always assigns static reference BL-1042 on consecutive orders
    setLastOrderRef('BL-1042');
    onClearCart();
    setStaleBadgeOffset(0);
    setPromoStacks(0);
    promoAppliedThisVisitRef.current = false;
    navigateRoute('checkout-complete');
    onRecordEvent({
      level: 'info',
      source: 'OrderService',
      persona: 'qa_tester',
      route: 'checkout-complete',
      message: 'Order submitted with confirmation reference BL-1042.',
    });
  };

  // Subtle Bug #14: Postal code drops leading zeros via numeric coercion on Overview
  const renderedPostal =
    checkoutInfo.postalCode.trim() && !Number.isNaN(Number(checkoutInfo.postalCode.trim()))
      ? String(Number(checkoutInfo.postalCode.trim()))
      : checkoutInfo.postalCode;

  const activeProduct =
    (selectedProductId ? getProductById(selectedProductId) : null) || PRODUCTS[0];

  // Subtle Bug #4 (Bolt Tee PDP price drift) & #5 (Trail Pack SKU transpose)
  const pdpDisplayPrice =
    activeProduct.id === 'bolt-cotton-tee' ? 16.49 : activeProduct.price;
  const pdpDisplaySku =
    activeProduct.id === 'trail-pack-24l' ? 'BL-PK-042' : activeProduct.sku;
  // Subtle Bug #8 (PDP stock spec contradiction on Merino Fleece)
  const pdpSpecs =
    activeProduct.id === 'merino-fleece-jacket'
      ? [...activeProduct.specs, 'Status: Out of stock']
      : activeProduct.specs;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 animate-fade-in">
      {/* Compact Workspace Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px]">
          <span className="font-mono font-semibold text-slate-900">
            {SANDBOX_USERNAME}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-slate-500">{ROUTE_LABELS[route] || route}</span>
          {remainingTimeLabel && (
            <>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-700">
                <Clock className="w-3.5 h-3.5 text-[#0F766E]" />
                {remainingTimeLabel}
                {candidateName ? ` · ${candidateName}` : ''}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onOpenFlagBug({
                persona: 'qa_tester',
                route,
              })
            }
            className="inline-flex items-center gap-1.5 h-8 px-3 text-[12.5px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bug className="w-3.5 h-3.5" />
            Flag Defect
          </button>

          <button
            type="button"
            onClick={() => setShowConsole((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 text-[12.5px] font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showConsole
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Console
          </button>

          <button
            type="button"
            data-test="reset-state"
            onClick={() => {
              // Subtle Bug #10: Intentionally preserves checkoutInfo on Reset
              onResetAppState();
              setSortOption('az');
              setSearchQuery('');
              setCategoryFilter('All');
              setStaleBadgeOffset(0);
              setPromoStacks(0);
              setPromoInput('');
              setPromoMessage(null);
              promoAppliedThisVisitRef.current = false;
              setCheckoutError(null);
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="button"
            data-test="shopping-cart-link"
            onClick={() => navigateRoute('cart')}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-[12.5px] font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md hover:border-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            Cart
            <span className="font-mono tabular-nums">({displayedCartCount})</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 h-8 px-2.5 text-[12.5px] font-medium text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </div>

      {/* Catalog View */}
      {route === 'inventory' && (
        <section data-test="inventory-container">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
            <div>
              <h1 className="text-[28px] font-bold tracking-tight text-slate-950">
                Products
              </h1>
              <p className="text-[14px] text-slate-500 mt-1">
                Free shipping on orders over $50 · Use code{' '}
                <code className="font-mono text-slate-800">SAVE10</code> at cart for 10% off.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-test="catalog-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products or SKU..."
                  className="h-9 w-56 sm:w-64 pl-9 pr-3 text-[13px] bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="sort-select" className="text-[13px] text-slate-500 whitespace-nowrap">
                  Sort
                </label>
                <select
                  id="sort-select"
                  data-test="product-sort-container"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as SortOption)}
                  className="h-9 px-3 text-[13px] font-medium text-slate-900 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  <option value="az">Name (A to Z)</option>
                  <option value="za">Name (Z to A)</option>
                  <option value="lohi">Price (low to high)</option>
                  <option value="hilo">Price (high to low)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 mb-6 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                data-test={`category-filter-${cat}`}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3.5 py-1.5 text-[13px] font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {visibleProducts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <p className="text-[15.5px] font-semibold text-slate-900">
                No products matched &ldquo;{searchQuery}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('All');
                }}
                className="mt-4 px-4 py-2 text-[13px] font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div
              data-test="inventory-list"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {visibleProducts.map((product) => {
                const added = inCart(product.id);
                return (
                  <article
                    key={product.id}
                    data-test="inventory-item"
                    className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-14px_rgba(15,23,42,0.18)]"
                  >
                    <button
                      type="button"
                      onClick={() => navigateRoute('product', product.id)}
                      className="block w-full aspect-[4/3] bg-[#F1F5F9] overflow-hidden text-left cursor-pointer"
                    >
                      <ProductImage
                        src={product.image}
                        alt={getImgAlt(product)}
                        className="transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>

                    <div className="p-5 flex-1 flex flex-col">
                      <div className="text-[12px] text-slate-500 flex items-center gap-1.5 mb-1">
                        <span>{product.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{product.sku}</span>
                      </div>

                      <button
                        type="button"
                        data-test="inventory-item-name"
                        onClick={() => navigateRoute('product', product.id)}
                        className="text-left text-[16px] font-semibold text-slate-950 hover:text-[#0F766E] transition-colors cursor-pointer"
                      >
                        {product.name}
                      </button>

                      <p className="text-[13.5px] text-slate-600 mt-1.5 leading-relaxed flex-1">
                        {product.shortDesc}
                      </p>

                      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                        <span
                          data-test="inventory-item-price"
                          className="font-mono tabular-nums font-semibold text-[16px] text-slate-950"
                        >
                          ${product.price.toFixed(2)}
                        </span>

                        {added ? (
                          <button
                            type="button"
                            data-test={`remove-${product.id}`}
                            onClick={() => handleRemoveFromCartView(product)}
                            className="px-3.5 py-2 text-[13px] font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-test={`add-to-cart-${product.id}`}
                            onClick={() => {
                              onAddToCart(product.id);
                              onRecordEvent({
                                level: 'info',
                                source: 'Cart',
                                persona: 'qa_tester',
                                route,
                                message: `Added ${product.name} ($${product.price.toFixed(2)}) to cart.`,
                              });
                            }}
                            className="px-3.5 py-2 text-[13px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Add to Cart
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Product Detail View */}
      {route === 'product' && (
        <section className="animate-fade-in">
          <button
            type="button"
            data-test="back-to-products"
            onClick={() => navigateRoute('inventory')}
            className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-slate-600 hover:text-slate-950 mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to products
          </button>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 bg-[#F1F5F9] aspect-[4/3] lg:aspect-auto lg:min-h-[420px]">
              <ProductImage src={activeProduct.image} alt={getImgAlt(activeProduct)} />
            </div>

            <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-between">
              <div>
                <div className="text-[12.5px] text-slate-500 flex items-center gap-2 mb-2">
                  <span>{activeProduct.category}</span>
                  <span aria-hidden="true">·</span>
                  <span data-test="pdp-sku" className="font-mono">
                    {pdpDisplaySku}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>In Stock</span>
                </div>

                <h1 className="text-[28px] font-bold tracking-tight text-slate-950">
                  {activeProduct.name}
                </h1>
                <p
                  data-test="pdp-price"
                  className="font-mono tabular-nums text-[22px] font-semibold text-slate-950 mt-3"
                >
                  ${pdpDisplayPrice.toFixed(2)}
                </p>

                <p className="text-[15px] text-slate-600 leading-relaxed mt-5">
                  {activeProduct.longDesc}
                </p>

                <ul
                  data-test="pdp-specs"
                  className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 gap-y-2 gap-x-4 text-[13.5px] text-slate-700"
                >
                  {pdpSpecs.map((spec) => (
                    <li key={spec} className="font-medium">
                      {spec}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center gap-3">
                {inCart(activeProduct.id) ? (
                  <button
                    type="button"
                    onClick={() => handleRemoveFromCartView(activeProduct)}
                    className="px-6 py-2.5 text-[14px] font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                  >
                    Remove from Cart
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAddToCart(activeProduct.id)}
                    className="px-6 py-2.5 text-[14px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
                  >
                    Add to Cart
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigateRoute('cart')}
                  className="px-5 py-2.5 text-[14px] font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  View Cart ({displayedCartCount})
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Cart View */}
      {route === 'cart' && (
        <section className="max-w-[920px] mx-auto animate-fade-in">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-[28px] font-bold tracking-tight text-slate-950">
                Your Cart
              </h1>
              <p className="text-[14px] text-slate-500 mt-1">
                Free shipping on orders over $50.00
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateRoute('inventory')}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-slate-600 hover:text-slate-950 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Continue shopping
            </button>
          </div>

          {cart.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <p className="text-[16px] font-semibold text-slate-900">Your cart is empty</p>
              <p className="text-[14px] text-slate-500 mt-1 mb-6">
                Add products from the catalog to test cart quantities, promo codes, and checkout.
              </p>
              <button
                type="button"
                onClick={() => navigateRoute('inventory')}
                className="px-5 py-2.5 text-[14px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
              >
                Browse Products
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="divide-y divide-slate-100">
                {cart.map((item) => {
                  const product = getProductById(item.productId);
                  if (!product) return null;
                  const lineTotal = getLineTotal(item);
                  return (
                    <div
                      key={item.productId}
                      className="p-5 flex flex-col sm:flex-row sm:items-center gap-4"
                    >
                      <div className="w-24 aspect-[4/3] rounded-lg bg-[#F1F5F9] overflow-hidden shrink-0">
                        <ProductImage src={product.image} alt={getImgAlt(product)} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-semibold text-slate-950">
                          {product.name}
                        </p>
                        <p className="text-[12.5px] text-slate-500 mt-0.5 font-mono">
                          {product.sku} · ${product.price.toFixed(2)} each
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => {
                              if (item.quantity <= 1) handleRemoveFromCartView(product);
                              else onUpdateQty(product.id, item.quantity - 1);
                            }}
                            className="p-1.5 text-slate-600 hover:text-slate-950 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono tabular-nums text-[13px] font-medium text-slate-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => onUpdateQty(product.id, item.quantity + 1)}
                            className="p-1.5 text-slate-600 hover:text-slate-950 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span
                          data-test={`cart-item-total-${product.id}`}
                          className="font-mono tabular-nums text-[15px] font-semibold text-slate-900 w-20 text-right"
                        >
                          ${lineTotal.toFixed(2)}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRemoveFromCartView(product)}
                          className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Promo Code & Summary Footer */}
              <div className="px-6 py-5 bg-slate-50 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end">
                <form onSubmit={handleApplyPromo} className="space-y-1.5">
                  <label
                    htmlFor="promo-code"
                    className="block text-[12.5px] font-medium text-slate-700"
                  >
                    Promo code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="promo-code"
                      data-test="promo-input"
                      type="text"
                      value={promoInput}
                      onChange={(e) => {
                        setPromoInput(e.target.value);
                        if (promoMessage) setPromoMessage(null);
                      }}
                      placeholder="SAVE10"
                      className="flex-1 h-9 px-3 text-[13px] font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
                    />
                    <button
                      type="submit"
                      data-test="promo-apply"
                      className="px-3.5 h-9 text-[13px] font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                  {promoMessage && (
                    <p
                      className={`text-[12px] ${
                        promoMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {promoMessage.text}
                    </p>
                  )}
                </form>

                <div className="flex flex-col sm:items-end gap-3">
                  <div className="space-y-1 text-[13.5px] sm:text-right w-full sm:w-auto">
                    <div className="flex sm:justify-end gap-6 text-slate-600">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">${subtotal.toFixed(2)}</span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex sm:justify-end gap-6 text-emerald-700">
                        <span>Discount ({Math.round(discountRate * 100)}%)</span>
                        <span className="font-mono tabular-nums">
                          -${discountAmount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    <div className="flex sm:justify-end gap-6 text-[16px] font-bold text-slate-950 pt-1">
                      <span>Estimated</span>
                      <span className="font-mono tabular-nums">
                        ${discountedSubtotal.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-test="checkout"
                    onClick={() => navigateRoute('checkout-step-one')}
                    className="px-6 py-2.5 text-[14px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg transition-colors cursor-pointer"
                  >
                    Checkout
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Checkout Step 1 */}
      {route === 'checkout-step-one' && (
        <section className="max-w-[560px] mx-auto animate-fade-in">
          <h1 className="text-[26px] font-bold tracking-tight text-slate-950 mb-1">
            Checkout: Your Information
          </h1>
          <p className="text-[14px] text-slate-500 mb-6">
            Step 1 of 2 — Enter shipping recipient details.
          </p>

          <form
            onSubmit={handleCheckoutStepOne}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4"
          >
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                First Name
              </label>
              <input
                type="text"
                data-test="firstName"
                value={checkoutInfo.firstName}
                onChange={(e) => {
                  // Subtle Bug #13: Regex strips hyphens and internal spaces from First Name
                  const sanitized = e.target.value.replace(/[\s-]/g, '');
                  setCheckoutInfo((prev) => ({ ...prev, firstName: sanitized }));
                }}
                placeholder="Mary-Ann"
                className="w-full h-11 px-3.5 text-[14px] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Last Name
              </label>
              <input
                type="text"
                data-test="lastName"
                value={checkoutInfo.lastName}
                onChange={(e) =>
                  setCheckoutInfo((prev) => ({ ...prev, lastName: e.target.value }))
                }
                placeholder="Rivera"
                className="w-full h-11 px-3.5 text-[14px] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Postal Code
              </label>
              <input
                type="text"
                data-test="postalCode"
                value={checkoutInfo.postalCode}
                onChange={(e) =>
                  setCheckoutInfo((prev) => ({ ...prev, postalCode: e.target.value }))
                }
                placeholder="02139"
                className="w-full h-11 px-3.5 text-[14px] font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {checkoutError && (
              <div
                role="alert"
                data-test="error"
                className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            <div className="pt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigateRoute('cart')}
                className="px-4 py-2 text-[13.5px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-test="continue"
                className="px-6 py-2.5 text-[14px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
              >
                Continue
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Checkout Step 2: Overview */}
      {route === 'checkout-step-two' && (
        <section className="max-w-[720px] mx-auto animate-fade-in">
          <h1 className="text-[26px] font-bold tracking-tight text-slate-950 mb-1">
            Checkout: Overview
          </h1>
          <p className="text-[14px] text-slate-500 mb-6">
            Step 2 of 2 — Review recipient details and order totals.
          </p>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-200 text-[13px] text-slate-700 flex flex-wrap gap-x-6 gap-y-1">
              <span>
                <span className="text-slate-500">Recipient:</span>{' '}
                {checkoutInfo.firstName} {checkoutInfo.lastName}
              </span>
              <span data-test="overview-postal">
                <span className="text-slate-500">Postal Code:</span>{' '}
                <code className="font-mono font-medium text-slate-900">
                  {renderedPostal}
                </code>
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {cart.map((item) => {
                const product = getProductById(item.productId);
                if (!product) return null;
                return (
                  <div
                    key={item.productId}
                    className="px-6 py-4 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-[14.5px] font-semibold text-slate-950">
                        {product.name}
                      </p>
                      <p className="text-[12.5px] text-slate-500 font-mono">
                        Qty {item.quantity} · {product.sku}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-[14.5px] font-semibold text-slate-900">
                      ${getLineTotal(item).toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="px-6 py-5 bg-slate-50 border-t border-slate-200 space-y-2 text-[14px]">
              <div className="flex justify-between text-slate-600">
                <span>Item subtotal</span>
                <span className="font-mono tabular-nums">${subtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Promo discount ({Math.round(discountRate * 100)}%)</span>
                  <span className="font-mono tabular-nums">
                    -${discountAmount.toFixed(2)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Shipping</span>
                <span data-test="shipping-label" className="font-mono tabular-nums">
                  {shippingFee === 0 ? 'FREE' : `$${shippingFee.toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax (8%)</span>
                <span data-test="tax-label" className="font-mono tabular-nums">
                  ${displayedTax.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-[16px] font-bold text-slate-950 pt-2 border-t border-slate-200">
                <span>Total</span>
                <span data-test="total-label" className="font-mono tabular-nums">
                  ${total.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="px-6 py-5 flex items-center justify-between gap-3">
              <button
                type="button"
                data-test="cancel-overview"
                onClick={() => {
                  // Subtle Bug #18: Cancel on Overview silently clears the cart
                  onClearCart();
                  setStaleBadgeOffset(0);
                  navigateRoute('inventory');
                }}
                className="px-4 py-2 text-[13.5px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-test="finish"
                onClick={handleFinishOrder}
                className="px-6 py-2.5 text-[14px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
              >
                Finish
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Checkout Complete */}
      {route === 'checkout-complete' && (
        <section className="max-w-[560px] mx-auto bg-white border border-slate-200 rounded-xl p-10 text-center animate-fade-in">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1
            data-test="complete-header"
            className="text-[24px] font-bold tracking-tight text-slate-950"
          >
            Order confirmed
          </h1>
          <p className="text-[14px] text-slate-600 mt-2 leading-relaxed">
            Reference{' '}
            <span data-test="order-ref" className="font-mono font-semibold text-slate-900">
              {lastOrderRef}
            </span>{' '}
            has been recorded for{' '}
            <span className="font-medium text-slate-800">
              {checkoutInfo.firstName || 'Customer'} {checkoutInfo.lastName}
            </span>
            .
          </p>
          <button
            type="button"
            onClick={() => navigateRoute('inventory')}
            className="mt-7 px-6 py-2.5 text-[14px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
          >
            Back to Products
          </button>
        </section>
      )}

      {/* Collapsible Diagnostic Console */}
      {showConsole && (
        <section className="mt-8 bg-[#0F172A] text-slate-200 rounded-xl overflow-hidden border border-slate-800 animate-fade-in">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-[12.5px] font-mono">
              <Terminal className="w-4 h-4 text-teal-400" />
              <span className="font-medium text-white">Event Console</span>
              <span className="text-slate-500">· {events.length} events</span>
            </div>
            <button
              type="button"
              onClick={() => setShowConsole(false)}
              className="text-[12px] text-slate-400 hover:text-white cursor-pointer"
            >
              Hide
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 font-mono text-[12px]">
            {events.length === 0 ? (
              <div className="px-4 py-6 text-slate-500 text-center">
                No events recorded yet.
              </div>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.id}
                  className="px-4 py-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1"
                >
                  <span className="text-slate-500 tabular-nums shrink-0">{ev.timestamp}</span>
                  <span className="text-sky-400 uppercase text-[11px] font-semibold shrink-0">
                    {ev.source}
                  </span>
                  <span className="text-slate-100 flex-1 min-w-[200px]">{ev.message}</span>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
