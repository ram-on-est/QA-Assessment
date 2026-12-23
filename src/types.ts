export type ViewTab = 'sandbox' | 'scanner' | 'bugs' | 'reports';

export type PersonaId = 'qa_tester';

export type BugDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Super Hard';

export type SandboxRoute =
  | 'login'
  | 'inventory'
  | 'product'
  | 'cart'
  | 'checkout-step-one'
  | 'checkout-step-two'
  | 'checkout-complete';

export type SortOption = 'az' | 'za' | 'lohi' | 'hilo';

export type BugSeverity = 'Critical' | 'High' | 'Medium' | 'Low';

export type BugStatus = 'Open' | 'Confirmed' | 'In Progress' | 'Resolved';

export type BugCategory =
  | 'Sorting & Filtering'
  | 'Data Integrity'
  | 'Cart & Pricing'
  | 'Promo & Discounts'
  | 'Form & Validation'
  | 'State Management'
  | 'Accessibility'
  | 'Order Flow';

export type TestSuiteId =
  | 'sorting'
  | 'search_filter'
  | 'pdp_integrity'
  | 'cart_math'
  | 'promo_logic'
  | 'checkout_validation'
  | 'pricing_fees'
  | 'state_lifecycle'
  | 'accessibility'
  | 'order_sequence';

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  image: string;
  shortDesc: string;
  longDesc: string;
  specs: string[];
  inStock: boolean;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface CheckoutInfo {
  firstName: string;
  lastName: string;
  postalCode: string;
}

export interface DiagnosticEvent {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'assert-pass' | 'assert-fail';
  source: string;
  persona: PersonaId | 'guest';
  route: SandboxRoute;
  message: string;
  durationMs?: number;
  selector?: string;
}

export interface BugAttachment {
  id: string;
  name: string;
  url: string;
  storagePath?: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface BugRecord {
  id: string;
  ruleId?: string;
  difficulty?: BugDifficulty;
  title: string;
  severity: BugSeverity;
  status: BugStatus;
  category: BugCategory;
  persona: PersonaId;
  route: SandboxRoute;
  selector: string;
  source: 'Manual' | 'Automated Scan';
  expected: string;
  actual: string;
  stepsToReproduce: string[];
  evidence: string;
  notes: string;
  attachments?: BugAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface TestAssertionResult {
  id: string;
  ruleId: string;
  suiteId: TestSuiteId;
  suiteName: string;
  persona: PersonaId;
  difficulty?: BugDifficulty;
  testName: string;
  status: 'passed' | 'failed';
  durationMs: number;
  selector: string;
  route: SandboxRoute;
  expected: string;
  actual: string;
  severity?: BugSeverity;
  category?: BugCategory;
  bugTitle?: string;
  stepsToReproduce?: string[];
  evidence?: string;
}

export interface ScanRun {
  id: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  suites: TestSuiteId[];
  totalChecks: number;
  passed: number;
  failed: number;
  newBugsLogged: number;
  results: TestAssertionResult[];
}

export interface ReportConfig {
  title: string;
  buildVersion: string;
  author: string;
  environment: string;
  notes: string;
  categoryFilter: BugCategory | 'all';
  severityFilter: BugSeverity | 'all';
  statusFilter: BugStatus | 'all';
  includePassedChecks: boolean;
  includeReproSteps: boolean;
  includeEvidence: boolean;
}

export interface SavedReport {
  id: string;
  createdAt: string;
  config: ReportConfig;
  summary: {
    totalBugs: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    openCount: number;
    resolvedCount: number;
    scanPassRate: number | null;
    totalChecks: number;
    passedChecks: number;
    failedChecks: number;
  };
  markdown: string;
  bugIds: string[];
}

export interface GradedBugItem {
  bugId: string;
  submittedTitle: string;
  matchedRuleId: string | null;
  matchedTitle: string | null;
  difficulty: BugDifficulty | null;
  points: 0 | 0.5 | 1;
  verdict: 'exact' | 'partial' | 'unmatched';
  feedback: string;
  missingFields: string[];
}

export interface TierScoreSummary {
  difficulty: BugDifficulty;
  points: number;
  maxPoints: number;
  exactCount: number;
  partialCount: number;
  missedCount: number;
}

export interface SubmissionResult {
  id: string;
  submittedAt: string;
  candidateName: string;
  totalPoints: number;
  maxPoints: number;
  percentage: number;
  exactCount: number;
  partialCount: number;
  unmatchedCount: number;
  missedCount: number;
  byTier: TierScoreSummary[];
  items: GradedBugItem[];
  missedRuleIds: string[];
  autoSubmitted?: boolean;
}

export interface TesterActivityLog {
  id: string;
  sessionId: string;
  actorName: string;
  actorEmail: string;
  action: string;
  route: string;
  details: string;
  timestamp: string;
}

export interface TesterSessionRecord {
  id: string;
  fullName: string;
  email: string;
  track: string;
  startedAt: string;
  submittedAt?: string;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  bugs: BugRecord[];
  submission: SubmissionResult | null;
  note?: string;
}
