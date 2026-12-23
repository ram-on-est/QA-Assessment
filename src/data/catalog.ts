import type { Product, TestSuiteId } from '../types';

export const SANDBOX_USERNAME = 'qa_tester';
export const DEMO_PASSWORD = 'secret_sauce';

export const TOTAL_HIDDEN_BUGS = 20;

export const PRODUCTS: Product[] = [
  {
    id: 'trail-pack-24l',
    slug: 'trail-pack-24l',
    sku: 'BL-PK-024',
    name: 'Trail Pack 24L',
    category: 'Carry Gear',
    price: 29.99,
    image: '/src/assets/images/product_trail_pack_1797989254077.jpg',
    shortDesc: 'Weather-resistant daily pack with padded 16-inch laptop sleeve and structured front organizer.',
    longDesc:
      'Built from matte ballistic nylon with YKK weather-sealed zippers, the Trail Pack 24L transitions cleanly between daily commuting and weekend day hikes. Dual side stretch pockets, sternum stabilization strap, and breathable mesh back panel keep load weight balanced.',
    specs: ['24L capacity', '890g dry weight', 'Recycled 840D nylon', '16" laptop sleeve'],
    inStock: true,
  },
  {
    id: 'commuter-bike-light',
    slug: 'commuter-bike-light',
    sku: 'BL-LT-800',
    name: 'Commuter Bike Light',
    category: 'Hardware',
    price: 9.99,
    image: '/src/assets/images/product_bike_light_1797989255468.jpg',
    shortDesc: 'Rechargeable 800-lumen anodized aluminum headlight with tool-free silicone handlebar mount.',
    longDesc:
      'Machined aluminum housing with IPX6 rain protection, USB-C fast charging, and five beam modes calibrated for city visibility. Lasts up to 14 hours on eco flash and attaches in seconds to round or aero bars.',
    specs: ['800 lumen max', 'USB-C rechargeable', 'IPX6 water resistance', '94g total weight'],
    inStock: true,
  },
  {
    id: 'bolt-cotton-tee',
    slug: 'bolt-cotton-tee',
    sku: 'BL-TS-101',
    name: 'Bolt Cotton Tee',
    category: 'Apparel',
    price: 15.99,
    image: '/src/assets/images/product_bolt_tee_1797989255667.jpg',
    shortDesc: 'Heavyweight 220gsm combed cotton tee featuring a minimalist embroidered chest emblem.',
    longDesc:
      'Pre-shrunk organic cotton jersey knitted with a dense, soft handfeel that holds its neckline wash after wash. Relaxed tailored fit designed for standalone wear or mid-layer comfort.',
    specs: ['100% organic cotton', '220gsm jersey knit', 'Pre-shrunk finish', 'Unisex regular fit'],
    inStock: true,
  },
  {
    id: 'merino-fleece-jacket',
    slug: 'merino-fleece-jacket',
    sku: 'BL-FL-402',
    name: 'Merino Quarter-Zip Fleece',
    category: 'Outerwear',
    price: 49.99,
    image: '/src/assets/images/product_fleece_jacket_1797989256897.jpg',
    shortDesc: 'Midweight brushed fleece pullover with stand collar and smooth concealed quarter zipper.',
    longDesc:
      'Engineered to trap warmth without bulk using lofted micro-fleece blended with natural merino fibers for odor resistance and breathability. Flatlock shoulder seams prevent pack chafing during long days outside.',
    specs: ['Merino fleece blend', '320gsm thermal loft', 'Flatlock seams', 'Machine washable'],
    inStock: true,
  },
  {
    id: 'organic-cotton-onesie',
    slug: 'organic-cotton-onesie',
    sku: 'BL-KD-008',
    name: 'Organic Cotton Onesie',
    category: 'Essentials',
    price: 7.99,
    image: '/src/assets/images/product_cotton_onesie_1797989258061.jpg',
    shortDesc: 'Soft charcoal heather organic cotton baby onesie with nickel-free shoulder snap closures.',
    longDesc:
      'GOTS-certified organic ring-spun cotton sewn with tagless interior care labels to eliminate irritation. Wide lap shoulder gussets allow quick dressing and durable rib binding keeps its shape.',
    specs: ['GOTS organic cotton', 'Nickel-free snaps', 'Tagless neck label', 'Sizes 3–18M'],
    inStock: true,
  },
  {
    id: 'raglan-crew-tee',
    slug: 'raglan-crew-tee',
    sku: 'BL-TS-204',
    name: 'Raglan Crew Tee',
    category: 'Apparel',
    price: 15.99,
    image: '/src/assets/images/product_crew_tee_1797989257996.jpg',
    shortDesc: 'Long-sleeve vintage baseball tee pairing off-white combed jersey with muted rust sleeves.',
    longDesc:
      'Classic curved-hem raglan construction cut for natural shoulder mobility. Woven from breathable midweight cotton with garment-dyed sleeves that soften subtly with every cycle.',
    specs: ['100% combed cotton', 'Raglan sleeve cut', 'Curved hem finish', 'Garment-dyed trim'],
    inStock: true,
  },
];

export const TEST_SUITES: { id: TestSuiteId; name: string; description: string }[] = [
  {
    id: 'sorting',
    name: 'Sorting & Comparator Edge Cases',
    description: 'Verifies numeric vs string sorting, reverse order pairs, and tail element bounds.',
  },
  {
    id: 'search_filter',
    name: 'Search & Category Filtering',
    description: 'Tests whitespace trimming, SKU queries, and category matching consistency.',
  },
  {
    id: 'pdp_integrity',
    name: 'Product Detail Data Parity',
    description: 'Compares catalog prices, SKUs, and availability copy against detail routes.',
  },
  {
    id: 'cart_math',
    name: 'Cart Quantities & Badge Sync',
    description: 'Audits quantity steppers, multi-unit subtotals, and header count updates.',
  },
  {
    id: 'promo_logic',
    name: 'Promo Code & Discount Rules',
    description: 'Checks case normalization and single-use discount application across routes.',
  },
  {
    id: 'checkout_validation',
    name: 'Checkout Input Sanitization',
    description: 'Tests hyphenated names, spaces, and postal codes with leading zeros.',
  },
  {
    id: 'pricing_fees',
    name: 'Tax & Shipping Threshold Math',
    description: 'Audits 8% tax accuracy on multi-SKU carts and free-shipping boundaries.',
  },
  {
    id: 'state_lifecycle',
    name: 'Reset & Navigation State',
    description: 'Verifies Reset and Cancel transitions clear or retain state appropriately.',
  },
  {
    id: 'accessibility',
    name: 'Media & Accessibility Audit',
    description: 'Inspects DOM image alt attributes against product labels.',
  },
  {
    id: 'order_sequence',
    name: 'Consecutive Order Uniqueness',
    description: 'Validates unique order confirmation IDs across back-to-back checkouts.',
  },
];

export const ROUTE_LABELS: Record<string, string> = {
  login: 'Login',
  inventory: 'Catalog (/inventory)',
  product: 'Product Detail (/item)',
  cart: 'Cart (/cart)',
  'checkout-step-one': 'Checkout Info (/checkout-step-one)',
  'checkout-step-two': 'Checkout Overview (/checkout-step-two)',
  'checkout-complete': 'Order Complete (/checkout-complete)',
};

export const QA_PROBE_AREAS = [
  'Compare every sort dropdown option against numeric and alphabetical expectations.',
  'Test catalog search with trailing spaces and filter every category chip.',
  'Cross-check SKU, price, and stock status between catalog cards and product detail pages.',
  'Adjust cart item quantities to 3+ and inspect the cart badge after deleting specific items.',
  'Probe promo code SAVE10 with lowercase input and across route navigation.',
  'Submit checkout names containing hyphens/spaces and postal codes starting with 0.',
  'Verify tax (8%) on 3+ distinct SKUs and shipping fees between $50 and $59.99.',
  'Test Reset, Cancel on Checkout Overview, image alt tags, and two consecutive orders.',
];

export function getProductById(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}
