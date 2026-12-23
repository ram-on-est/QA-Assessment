import { TEST_SUITES } from '../data/catalog';
import type {
  BugCategory,
  BugDifficulty,
  BugRecord,
  BugSeverity,
  SandboxRoute,
  TestAssertionResult,
  TestSuiteId,
} from '../types';

export interface DefectRule {
  ruleId: string;
  difficulty: BugDifficulty;
  suiteId: TestSuiteId;
  testName: string;
  bugTitle: string;
  severity: BugSeverity;
  category: BugCategory;
  route: SandboxRoute;
  selector: string;
  expected: string;
  actual: string;
  stepsToReproduce: string[];
  evidence: string;
  simulatedDurationMs: number;
  matchKeywords: string[];
}

export const DEFECT_RULES: DefectRule[] = [
  // =========================================================================
  // EASY (5 bugs)
  // =========================================================================
  {
    ruleId: 'SUBTLE_PRICE_SORT_LEX',
    difficulty: 'Easy',
    suiteId: 'sorting',
    testName: 'Verify Price (low to high) sorts numerically rather than alphabetically',
    bugTitle: 'Price (low to high) sorts lexicographically as strings',
    severity: 'High',
    category: 'Sorting & Filtering',
    route: 'inventory',
    selector: '[data-test="product-sort-container"]',
    expected: 'Items ordered numerically: $7.99, $9.99, $15.99, $15.99, $29.99, $49.99.',
    actual: 'Ordered as text: $15.99, $15.99, $29.99, $49.99, $7.99, $9.99 ("1" < "2" < "4" < "7" < "9").',
    stepsToReproduce: [
      'Sign in as "qa_tester".',
      'Select "Price (low to high)" in the Sort dropdown.',
      'Observe $7.99 Organic Cotton Onesie and $9.99 Commuter Bike Light sorted at the end.',
    ],
    evidence: 'String comparator: "15.99".localeCompare("7.99") < 0 · Order: [15.99, 15.99, 29.99, 49.99, 7.99, 9.99]',
    simulatedDurationMs: 64,
    matchKeywords: ['low to high', 'price sort', 'sort', 'lexicograph', 'string', '7.99', '9.99', '15.99', '49.99'],
  },
  {
    ruleId: 'SUBTLE_CATEGORY_APPAREL_MISS',
    difficulty: 'Easy',
    suiteId: 'search_filter',
    testName: 'Verify Apparel category filter displays every apparel SKU',
    bugTitle: 'Apparel category filter omits Raglan Crew Tee',
    severity: 'High',
    category: 'Sorting & Filtering',
    route: 'inventory',
    selector: '[data-test="category-filter-Apparel"]',
    expected: 'Selecting "Apparel" displays both Bolt Cotton Tee and Raglan Crew Tee (2 items).',
    actual: 'Only 1 item renders (Bolt Cotton Tee); Raglan Crew Tee is silently dropped.',
    stepsToReproduce: [
      'Click the "Apparel" category tab on the catalog page.',
      'Count displayed products and check for Raglan Crew Tee.',
    ],
    evidence: 'Expected count: 2 (BL-TS-101, BL-TS-204) · Actual count: 1 (BL-TS-204 omitted)',
    simulatedDurationMs: 63,
    matchKeywords: ['apparel', 'raglan', 'category', 'filter', 'missing', 'omit', '1 item'],
  },
  {
    ruleId: 'SUBTLE_PDP_PRICE_DRIFT',
    difficulty: 'Easy',
    suiteId: 'pdp_integrity',
    testName: 'Verify catalog price matches Product Detail Page price across all SKUs',
    bugTitle: 'Bolt Cotton Tee price drifts from $15.99 to $16.49 on PDP',
    severity: 'Critical',
    category: 'Data Integrity',
    route: 'product',
    selector: '[data-test="pdp-price"]',
    expected: 'Bolt Cotton Tee displays $15.99 consistently on catalog, PDP, and cart.',
    actual: 'Catalog card shows $15.99 while Product Detail Page shows $16.49 (+$0.50 mismatch).',
    stepsToReproduce: [
      'Note the price of "Bolt Cotton Tee" on the catalog grid ($15.99).',
      'Click the product title to open its detail view.',
      'Compare the displayed PDP price ($16.49).',
    ],
    evidence: 'Catalog price: $15.99 · PDP price: $16.49 · Delta: +$0.50 on BL-TS-101',
    simulatedDurationMs: 88,
    matchKeywords: ['bolt', '16.49', '15.99', 'price mismatch', 'price drift', 'detail', 'pdp', '0.50'],
  },
  {
    ruleId: 'SUBTLE_PDP_STOCK_CONTRADICTION',
    difficulty: 'Easy',
    suiteId: 'pdp_integrity',
    testName: 'Verify stock status label matches item availability specifications',
    bugTitle: 'Merino Fleece shows "In Stock" header but "Out of stock" in specs',
    severity: 'Medium',
    category: 'Data Integrity',
    route: 'product',
    selector: '[data-test="pdp-specs"]',
    expected: 'Availability text matches across header metadata, specs list, and CTA button.',
    actual: 'Header reads "In Stock" and Add to Cart is enabled, yet specs list displays "Status: Out of stock".',
    stepsToReproduce: [
      'Open "Merino Quarter-Zip Fleece" detail page.',
      'Read the top metadata line ("In Stock").',
      'Read the final specification entry ("Status: Out of stock").',
    ],
    evidence: 'Conflict on BL-FL-402: header="In Stock", spec="Status: Out of stock", button=enabled',
    simulatedDurationMs: 74,
    matchKeywords: ['merino', 'fleece', 'out of stock', 'in stock', 'availability', 'spec', 'contradict'],
  },
  {
    ruleId: 'SUBTLE_PROMO_CASE_EXPIRED',
    difficulty: 'Easy',
    suiteId: 'promo_logic',
    testName: 'Verify promo code matching handles lowercase input cleanly',
    bugTitle: 'Lowercase "save10" rejected with misleading "Code expired" error',
    severity: 'Low',
    category: 'Promo & Discounts',
    route: 'cart',
    selector: '[data-test="promo-input"]',
    expected: '"save10" normalizes to uppercase and applies 10% discount.',
    actual: 'Case-sensitive check fails and displays misleading message: "Promo code has expired."',
    stepsToReproduce: [
      'Add an item and open Cart.',
      'Type "save10" (all lowercase) into the promo code field.',
      'Click Apply and read the error message.',
    ],
    evidence: 'Input: "save10" · Valid code: "SAVE10" · Wrong message: "Promo code has expired."',
    simulatedDurationMs: 56,
    matchKeywords: ['save10', 'lowercase', 'expired', 'promo', 'case', 'discount'],
  },

  // =========================================================================
  // MEDIUM (5 bugs)
  // =========================================================================
  {
    ruleId: 'SUBTLE_ZA_ORDER_SWAP',
    difficulty: 'Medium',
    suiteId: 'sorting',
    testName: 'Verify Name (Z to A) strictly reverses alphabetical order',
    bugTitle: 'Name (Z to A) transposes Merino Fleece ahead of Organic Onesie',
    severity: 'Medium',
    category: 'Sorting & Filtering',
    route: 'inventory',
    selector: '[data-test="product-sort-container"]',
    expected: 'Trail Pack 24L -> Raglan Crew Tee -> Organic Cotton Onesie -> Merino Quarter-Zip Fleece -> Commuter Bike Light -> Bolt Cotton Tee.',
    actual: 'Indices 2 and 3 are swapped: Merino Quarter-Zip Fleece precedes Organic Cotton Onesie.',
    stepsToReproduce: [
      'Open the catalog and choose "Name (Z to A)".',
      'Read item positions #3 and #4 from left to right.',
    ],
    evidence: 'Index[2]: "Merino Quarter-Zip Fleece" · Index[3]: "Organic Cotton Onesie" (expected swapped)',
    simulatedDurationMs: 58,
    matchKeywords: ['z to a', 'z-a', 'merino', 'organic', 'swap', 'transpose', 'alphabetical', 'reverse'],
  },
  {
    ruleId: 'SUBTLE_HIGH_LOW_TAIL_PIN',
    difficulty: 'Medium',
    suiteId: 'sorting',
    testName: 'Verify Price (high to low) includes the final catalog element',
    bugTitle: 'Price (high to low) excludes the last item via off-by-one slice',
    severity: 'Medium',
    category: 'Sorting & Filtering',
    route: 'inventory',
    selector: '[data-test="inventory-list"]',
    expected: 'Lowest-priced item ($7.99 Organic Cotton Onesie) finishes last in descending order.',
    actual: 'Off-by-one sort leaves Raglan Crew Tee ($15.99) pinned at the last slot after $7.99.',
    stepsToReproduce: [
      'Select "Price (high to low)" on the catalog page.',
      'Check the price of the final card in the bottom-right position.',
    ],
    evidence: 'Sorted tail: [..., $9.99, $7.99, $15.99] · Slice excluded final index (Raglan Crew Tee)',
    simulatedDurationMs: 71,
    matchKeywords: ['high to low', 'last item', 'tail', 'raglan', 'off-by-one', 'descending', '15.99', '7.99'],
  },
  {
    ruleId: 'SUBTLE_SEARCH_TRAILING_SPACE',
    difficulty: 'Medium',
    suiteId: 'search_filter',
    testName: 'Confirm catalog search trims leading/trailing whitespace',
    bugTitle: 'Search returns zero matches when query contains trailing space',
    severity: 'Medium',
    category: 'Sorting & Filtering',
    route: 'inventory',
    selector: '[data-test="catalog-search"]',
    expected: 'Searching "pack " matches "Trail Pack 24L" after trimming whitespace.',
    actual: 'Empty state shown: "No products matched \'pack \'". Input is not trimmed before filtering.',
    stepsToReproduce: [
      'Focus the catalog search box.',
      'Type "pack " with a trailing space (common on mobile autocomplete).',
      'Observe zero products displayed.',
    ],
    evidence: 'Query length: 5 ("pack ") · Trimmed matches: 1 · Rendered matches: 0',
    simulatedDurationMs: 52,
    matchKeywords: ['search', 'trailing space', 'whitespace', 'trim', 'zero', 'no products'],
  },
  {
    ruleId: 'SUBTLE_CHECKOUT_HYPHEN_STRIP',
    difficulty: 'Medium',
    suiteId: 'checkout_validation',
    testName: 'Verify First Name preserves hyphens and internal spaces',
    bugTitle: 'Checkout strips hyphens and spaces from First Name input',
    severity: 'Medium',
    category: 'Form & Validation',
    route: 'checkout-step-one',
    selector: '[data-test="firstName"]',
    expected: '"Mary-Ann" and "De La Cruz" remain intact through checkout confirmation.',
    actual: 'Regex sanitization strips punctuation and spaces into "MaryAnn" / "DeLaCruz".',
    stepsToReproduce: [
      'Proceed to Checkout Information with any cart item.',
      'Type "Mary-Ann" into the First Name field.',
      'Observe hyphen stripped immediately on input.',
    ],
    evidence: 'Input: "Mary-Ann" · Stored state: "MaryAnn" · Sanitizer regex removed /[^a-zA-Z]/',
    simulatedDurationMs: 49,
    matchKeywords: ['first name', 'hyphen', 'space', 'strip', 'mary-ann', 'maryann', 'checkout'],
  },
  {
    ruleId: 'SUBTLE_CANCEL_WIPES_CART',
    difficulty: 'Medium',
    suiteId: 'state_lifecycle',
    testName: 'Confirm Cancel on Checkout Overview returns to Catalog with cart preserved',
    bugTitle: 'Clicking Cancel on Checkout Overview silently deletes all cart items',
    severity: 'High',
    category: 'State Management',
    route: 'checkout-step-two',
    selector: '[data-test="cancel-overview"]',
    expected: 'Cancel navigates back to /inventory leaving cart items untouched.',
    actual: 'Cart is unexpectedly emptied to 0 items during Cancel navigation.',
    stepsToReproduce: [
      'Add 1 or more products and advance to Checkout Overview.',
      'Click "Cancel".',
      'Observe the Cart count dropped to (0).',
    ],
    evidence: 'Action: Cancel (/checkout-step-two) · Cart count before: >0 · After: 0',
    simulatedDurationMs: 73,
    matchKeywords: ['cancel', 'overview', 'wipe', 'clear cart', 'empty cart', 'deletes', 'lost'],
  },

  // =========================================================================
  // HARD (5 bugs)
  // =========================================================================
  {
    ruleId: 'SUBTLE_PDP_SKU_TRANSPOSED',
    difficulty: 'Hard',
    suiteId: 'pdp_integrity',
    testName: 'Assert SKU matches identically between catalog card and PDP header',
    bugTitle: 'Trail Pack 24L SKU digits transpose on detail page (024 → 042)',
    severity: 'Low',
    category: 'Data Integrity',
    route: 'product',
    selector: '[data-test="pdp-sku"]',
    expected: 'SKU reads "BL-PK-024" on both catalog grid and Product Detail page.',
    actual: 'PDP displays "BL-PK-042" while catalog card shows "BL-PK-024".',
    stepsToReproduce: [
      'Note SKU "BL-PK-024" on the Trail Pack 24L catalog card.',
      'Click into Trail Pack 24L Product Detail view.',
      'Inspect the SKU metadata line above the title.',
    ],
    evidence: 'Catalog SKU: BL-PK-024 · PDP SKU: BL-PK-042',
    simulatedDurationMs: 69,
    matchKeywords: ['sku', 'bl-pk-024', 'bl-pk-042', '042', '024', 'trail pack', 'transpose'],
  },
  {
    ruleId: 'SUBTLE_QTY_SUBTOTAL_CAP',
    difficulty: 'Hard',
    suiteId: 'cart_math',
    testName: 'Verify Cart line total multiplies unit price accurately for quantity ≥ 3',
    bugTitle: 'Commuter Bike Light subtotal caps billing at 2 units when qty is 3+',
    severity: 'Critical',
    category: 'Cart & Pricing',
    route: 'cart',
    selector: '[data-test="cart-item-total-commuter-bike-light"]',
    expected: 'Qty 3 of Commuter Bike Light ($9.99) totals $29.97.',
    actual: 'Displayed line total and cart subtotal stay capped at 2 units ($19.98).',
    stepsToReproduce: [
      'Add "Commuter Bike Light" ($9.99) to cart.',
      'Open Cart and click "+" twice to set quantity to 3.',
      'Compare line total ($19.98) against 3 × $9.99 ($29.97).',
    ],
    evidence: 'Qty: 3 · Unit: $9.99 · Expected: $29.97 · Rendered: $19.98 (underbilled $9.99)',
    simulatedDurationMs: 92,
    matchKeywords: ['bike light', 'qty', 'quantity', 'cap', '2 units', '19.98', '29.97', 'subtotal'],
  },
  {
    ruleId: 'SUBTLE_CHECKOUT_POSTAL_ZERO',
    difficulty: 'Hard',
    suiteId: 'checkout_validation',
    testName: 'Assert Postal Code preserves leading zeros on Checkout Overview',
    bugTitle: 'Postal Code drops leading zero (02139 → 2139) on Overview',
    severity: 'High',
    category: 'Form & Validation',
    route: 'checkout-step-two',
    selector: '[data-test="overview-postal"]',
    expected: 'Postal code "02139" renders identically on Checkout Overview.',
    actual: 'Numeric coercion strips leading zero and displays "2139".',
    stepsToReproduce: [
      'Enter "02139" in the Postal Code field on Checkout Step 1.',
      'Complete First and Last Name and click Continue.',
      'Inspect the Shipping destination postal code on Step 2.',
    ],
    evidence: 'Input: "02139" · Overview rendered: "2139" · Coerced via Number(postalCode)',
    simulatedDurationMs: 62,
    matchKeywords: ['postal', 'zip', 'leading zero', '02139', '2139', 'drops zero'],
  },
  {
    ruleId: 'SUBTLE_SHIPPING_THRESHOLD_GAP',
    difficulty: 'Hard',
    suiteId: 'pricing_fees',
    testName: 'Confirm "Free shipping over $50" waives shipping fee at $50.00–$59.99',
    bugTitle: 'Orders between $50.00 and $59.99 charged $4.99 despite Free Shipping banner',
    severity: 'High',
    category: 'Cart & Pricing',
    route: 'checkout-step-two',
    selector: '[data-test="shipping-label"]',
    expected: 'Subtotal ≥ $50.00 receives $0.00 shipping as advertised in Cart.',
    actual: 'Checkout Overview checks threshold >= $60.00, silently charging $4.99 between $50 and $59.99.',
    stepsToReproduce: [
      'Add Merino Fleece ($49.99) + Organic Onesie ($7.99) = $57.98 subtotal.',
      'Read "Free shipping on orders over $50" note in Cart.',
      'Proceed to Checkout Overview and inspect the Shipping fee ($4.99).',
    ],
    evidence: 'Banner threshold: $50.00 · Checkout code threshold: $60.00 · Overcharged $4.99 at $57.98',
    simulatedDurationMs: 79,
    matchKeywords: ['shipping', 'free shipping', '4.99', '50', '60', 'threshold'],
  },
  {
    ruleId: 'SUBTLE_RESET_RETAINS_FORM',
    difficulty: 'Hard',
    suiteId: 'state_lifecycle',
    testName: 'Verify Reset clears cart, event log, and stored checkout recipient inputs',
    bugTitle: 'Reset button leaves previous Checkout form values pre-populated',
    severity: 'Medium',
    category: 'State Management',
    route: 'checkout-step-one',
    selector: '[data-test="reset-state"]',
    expected: 'Clicking Reset wipes cart items, stale badges, console logs, and recipient fields.',
    actual: 'First Name, Last Name, and Postal Code survive Reset and reappear on next checkout.',
    stepsToReproduce: [
      'Add an item, open Checkout Info, and enter recipient name + postal code.',
      'Click the toolbar "Reset" button.',
      'Add a new item and reopen Checkout Info — old values remain populated.',
    ],
    evidence: 'State leak: checkoutInfo not cleared inside handleResetAppState()',
    simulatedDurationMs: 67,
    matchKeywords: ['reset', 'retains', 'prefilled', 'checkout form', 'recipient', 'persist', 'not cleared'],
  },

  // =========================================================================
  // SUPER HARD (5 bugs)
  // =========================================================================
  {
    ruleId: 'SUBTLE_REMOVE_STALE_BADGE',
    difficulty: 'Super Hard',
    suiteId: 'cart_math',
    testName: 'Confirm header Cart count updates immediately when removing items inside /cart',
    bugTitle: 'Removing Organic Onesie inside Cart leaves toolbar count inflated by +1',
    severity: 'High',
    category: 'Cart & Pricing',
    route: 'cart',
    selector: '[data-test="shopping-cart-link"]',
    expected: 'Removing 1 of 2 cart items decrements the Cart badge from (2) to (1).',
    actual: 'Row is deleted from /cart, yet toolbar badge remains stuck at (2) until page reset.',
    stepsToReproduce: [
      'Add Trail Pack 24L and Organic Cotton Onesie to cart (count = 2).',
      'Open Cart and click Remove on Organic Cotton Onesie.',
      'Compare remaining row count (1) with toolbar Cart count (2).',
    ],
    evidence: 'Rows rendered: 1 · Header badge value: 2 · Desync triggered by BL-KD-008 removal',
    simulatedDurationMs: 81,
    matchKeywords: ['onesie', 'badge', 'stale', 'cart count', 'toolbar', 'inflated', 'remove'],
  },
  {
    ruleId: 'SUBTLE_PROMO_DOUBLE_STACK',
    difficulty: 'Super Hard',
    suiteId: 'promo_logic',
    testName: 'Ensure single-use promo code SAVE10 cannot stack multiple times',
    bugTitle: 'Promo code SAVE10 stacks again after navigating away from Cart',
    severity: 'Critical',
    category: 'Promo & Discounts',
    route: 'cart',
    selector: '[data-test="promo-apply"]',
    expected: 'SAVE10 applies a single 10% discount and blocks repeat redemption.',
    actual: 'Returning to Catalog clears the local guard while keeping applied count, stacking 20%, 30%+ off.',
    stepsToReproduce: [
      'Add any product to cart and apply promo code "SAVE10" (10% off).',
      'Navigate back to Products, then return to Cart.',
      'Enter "SAVE10" and click Apply a second time to stack another 10% off.',
    ],
    evidence: 'Discount state stacked: 2× SAVE10 applied (20% total instead of 10% max)',
    simulatedDurationMs: 104,
    matchKeywords: ['stack', 'save10', 'twice', 'double', '20%', 'repeat', 'navigate', 'multiple'],
  },
  {
    ruleId: 'SUBTLE_TAX_DRIFT_MULTI_SKU',
    difficulty: 'Super Hard',
    suiteId: 'pricing_fees',
    testName: 'Verify 8% sales tax remains exact when cart has 3+ distinct SKUs',
    bugTitle: 'Tax calculation adds hidden $0.19 drift on baskets with 3+ distinct SKUs',
    severity: 'Critical',
    category: 'Cart & Pricing',
    route: 'checkout-step-two',
    selector: '[data-test="tax-label"]',
    expected: 'Tax equals exactly (discounted subtotal × 0.08) rounded to 2 decimal places.',
    actual: 'When 3 or more unique SKUs are in the cart, computed tax is silently inflated by +$0.19.',
    stepsToReproduce: [
      'Add any 3 distinct products to the cart.',
      'Advance to Checkout Overview.',
      'Calculate displayed subtotal × 0.08 and compare against the Tax line item.',
    ],
    evidence: 'Condition: cart.length >= 3 · Formula drift: +(0.19) added to rounded 8% tax',
    simulatedDurationMs: 85,
    matchKeywords: ['tax', '0.19', '3+', 'three', 'distinct', 'drift', '8%', 'sku'],
  },
  {
    ruleId: 'SUBTLE_IMG_ALT_SWAP',
    difficulty: 'Super Hard',
    suiteId: 'accessibility',
    testName: 'Verify every product thumbnail alt attribute matches its visible card title',
    bugTitle: 'Swapped image alt text between Organic Cotton Onesie and Raglan Crew Tee',
    severity: 'Medium',
    category: 'Accessibility',
    route: 'inventory',
    selector: '[data-test="inventory-item-img"]',
    expected: 'Organic Cotton Onesie img alt equals "Organic Cotton Onesie".',
    actual: 'Onesie alt reads "Raglan Crew Tee" and Raglan Tee alt reads "Organic Cotton Onesie".',
    stepsToReproduce: [
      'Open DevTools Elements panel on the catalog grid.',
      'Inspect the <img> alt attributes on Organic Cotton Onesie and Raglan Crew Tee.',
    ],
    evidence: 'BL-KD-008 alt="Raglan Crew Tee" · BL-TS-204 alt="Organic Cotton Onesie"',
    simulatedDurationMs: 47,
    matchKeywords: ['alt', 'accessibility', 'screen reader', 'swap', 'img', 'onesie', 'raglan'],
  },
  {
    ruleId: 'SUBTLE_ORDER_REF_DUPLICATE',
    difficulty: 'Super Hard',
    suiteId: 'order_sequence',
    testName: 'Verify consecutive orders generate distinct confirmation reference numbers',
    bugTitle: 'Second consecutive checkout reuses duplicate Order Reference BL-1042',
    severity: 'High',
    category: 'Order Flow',
    route: 'checkout-complete',
    selector: '[data-test="order-ref"]',
    expected: 'Each completed order receives a unique incrementing reference ID.',
    actual: 'Order #1 and Order #2 both return identical reference "BL-1042".',
    stepsToReproduce: [
      'Complete a checkout order and note the Order Reference (BL-1042).',
      'Return to Products, add another item, and complete a second order.',
      'Compare the second Order Reference (still BL-1042).',
    ],
    evidence: 'Order 1 ref: BL-1042 · Order 2 ref: BL-1042 · Collision detected',
    simulatedDurationMs: 95,
    matchKeywords: ['order ref', 'bl-1042', 'duplicate', 'same order', 'reference', 'consecutive', 'second'],
  },
];

// Healthy control assertions so scan reports reflect realistic pass/fail balance
const CONTROL_PASSES: Omit<TestAssertionResult, 'id' | 'persona' | 'suiteName'>[] = [
  {
    ruleId: 'CTRL_AUTH_LOGIN',
    suiteId: 'state_lifecycle',
    testName: 'Verify qa_tester credentials authenticate into /inventory',
    status: 'passed',
    durationMs: 41,
    selector: '[data-test="login-button"]',
    route: 'login',
    expected: 'Valid credentials create active sandbox session.',
    actual: 'Session initialized cleanly for qa_tester.',
  },
  {
    ruleId: 'CTRL_AZ_SORT',
    suiteId: 'sorting',
    testName: 'Verify default Name (A to Z) ordering',
    status: 'passed',
    durationMs: 36,
    selector: '[data-test="product-sort-container"]',
    route: 'inventory',
    expected: 'Catalog starts sorted Bolt -> Commuter -> Merino -> Organic -> Raglan -> Trail.',
    actual: 'All 6 items matched strict A–Z sequence.',
  },
  {
    ruleId: 'CTRL_CATALOG_IMAGES_LOAD',
    suiteId: 'accessibility',
    testName: 'Verify all 6 product images load without broken URLs',
    status: 'passed',
    durationMs: 44,
    selector: '[data-test="inventory-item-img"]',
    route: 'inventory',
    expected: '6/6 thumbnails return naturalWidth > 0.',
    actual: 'All 6 studio photographs loaded cleanly.',
  },
  {
    ruleId: 'CTRL_SINGLE_ITEM_TAX',
    suiteId: 'pricing_fees',
    testName: 'Verify 8% tax math for single-SKU cart under $50',
    status: 'passed',
    durationMs: 39,
    selector: '[data-test="tax-label"]',
    route: 'checkout-step-two',
    expected: 'Trail Pack ($29.99) taxes at $2.40 (8%).',
    actual: 'Single-SKU tax computed accurately at $2.40.',
  },
  {
    ruleId: 'CTRL_EMPTY_CART_GUARD',
    suiteId: 'cart_math',
    testName: 'Confirm empty Cart view hides Checkout CTA',
    status: 'passed',
    durationMs: 29,
    selector: '[data-test="checkout"]',
    route: 'cart',
    expected: 'Empty cart shows Browse Products state.',
    actual: 'Checkout action unavailable when cart length is 0.',
  },
  {
    ruleId: 'CTRL_REQUIRED_FORM_FIELDS',
    suiteId: 'checkout_validation',
    testName: 'Confirm blank checkout fields block progression',
    status: 'passed',
    durationMs: 33,
    selector: '[data-test="continue"]',
    route: 'checkout-step-one',
    expected: 'Inline error shown for empty First Name, Last Name, or Postal Code.',
    actual: 'Required-field validation triggered correctly.',
  },
  {
    ruleId: 'CTRL_SEARCH_EXACT_MATCH',
    suiteId: 'search_filter',
    testName: 'Verify trimmed exact keyword search returns expected item',
    status: 'passed',
    durationMs: 31,
    selector: '[data-test="catalog-search"]',
    route: 'inventory',
    expected: 'Searching "fleece" displays Merino Quarter-Zip Fleece.',
    actual: '1 exact match returned in 31ms.',
  },
  {
    ruleId: 'CTRL_PROMO_UPPERCASE_FIRST',
    suiteId: 'promo_logic',
    testName: 'Verify first application of uppercase SAVE10 applies 10% discount',
    status: 'passed',
    durationMs: 42,
    selector: '[data-test="promo-input"]',
    route: 'cart',
    expected: 'Entering "SAVE10" once deducts 10% from subtotal.',
    actual: '10% discount applied correctly on first redemption.',
  },
];

export function generateBugId(existing: BugRecord[]): string {
  const maxNum = existing.reduce((acc, b) => {
    const match = b.id.match(/BUG-(\d+)/);
    return match ? Math.max(acc, parseInt(match[1], 10)) : acc;
  }, 0);
  return `BUG-${String(maxNum + 1).padStart(3, '0')}`;
}

export function buildAssertionResults(suites: TestSuiteId[]): TestAssertionResult[] {
  const suiteLookup = Object.fromEntries(TEST_SUITES.map((s) => [s.id, s.name])) as Record<
    TestSuiteId,
    string
  >;
  const results: TestAssertionResult[] = [];

  for (const suiteId of suites) {
    for (const ctrl of CONTROL_PASSES.filter((c) => c.suiteId === suiteId)) {
      results.push({
        ...ctrl,
        id: `${ctrl.ruleId}-${Date.now()}`,
        persona: 'qa_tester',
        suiteName: suiteLookup[suiteId],
      });
    }

    for (const rule of DEFECT_RULES.filter((r) => r.suiteId === suiteId)) {
      results.push({
        id: `${rule.ruleId}-${Date.now()}`,
        ruleId: rule.ruleId,
        difficulty: rule.difficulty,
        suiteId,
        suiteName: suiteLookup[suiteId],
        persona: 'qa_tester',
        testName: rule.testName,
        status: 'failed',
        durationMs: rule.simulatedDurationMs,
        selector: rule.selector,
        route: rule.route,
        expected: rule.expected,
        actual: rule.actual,
        severity: rule.severity,
        category: rule.category,
        bugTitle: rule.bugTitle,
        stepsToReproduce: rule.stepsToReproduce,
        evidence: rule.evidence,
      });
    }
  }

  return results;
}

export function createInitialSeedBugs(): BugRecord[] {
  return [];
}

export function severityWeight(severity: BugSeverity): number {
  switch (severity) {
    case 'Critical':
      return 4;
    case 'High':
      return 3;
    case 'Medium':
      return 2;
    case 'Low':
      return 1;
  }
}

export function difficultyWeight(difficulty?: BugDifficulty): number {
  switch (difficulty) {
    case 'Super Hard':
      return 4;
    case 'Hard':
      return 3;
    case 'Medium':
      return 2;
    case 'Easy':
      return 1;
    default:
      return 0;
  }
}
