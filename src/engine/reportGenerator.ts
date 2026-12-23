import { ROUTE_LABELS, TOTAL_HIDDEN_BUGS } from '../data/catalog';
import { severityWeight } from './defectMatrix';
import type { BugRecord, BugSeverity, ReportConfig, ScanRun } from '../types';

export interface ReportSummary {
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
  bySeverity: { severity: BugSeverity; count: number }[];
  byCategory: { category: string; count: number }[];
  hiddenDiscoveredCount: number;
}

export function filterBugsForReport(bugs: BugRecord[], config: ReportConfig): BugRecord[] {
  return bugs
    .filter((b) =>
      config.categoryFilter === 'all' ? true : b.category === config.categoryFilter,
    )
    .filter((b) =>
      config.severityFilter === 'all' ? true : b.severity === config.severityFilter,
    )
    .filter((b) => (config.statusFilter === 'all' ? true : b.status === config.statusFilter))
    .sort(
      (a, b) =>
        severityWeight(b.severity) - severityWeight(a.severity) || a.id.localeCompare(b.id),
    );
}

export function computeReportSummary(
  bugs: BugRecord[],
  latestScan: ScanRun | null,
): ReportSummary {
  const counts: Record<BugSeverity, number> = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  const categoryMap = new Map<string, number>();

  let openCount = 0;
  let resolvedCount = 0;

  for (const bug of bugs) {
    counts[bug.severity] += 1;
    categoryMap.set(bug.category, (categoryMap.get(bug.category) || 0) + 1);
    if (bug.status === 'Resolved') resolvedCount += 1;
    else openCount += 1;
  }

  const totalChecks = latestScan?.totalChecks || 0;
  const passedChecks = latestScan?.passed || 0;
  const failedChecks = latestScan?.failed || 0;
  const scanPassRate =
    totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 1000) / 10 : null;

  const uniqueHiddenRules = new Set(bugs.map((b) => b.ruleId).filter(Boolean));

  return {
    totalBugs: bugs.length,
    critical: counts.Critical,
    high: counts.High,
    medium: counts.Medium,
    low: counts.Low,
    openCount,
    resolvedCount,
    scanPassRate,
    totalChecks,
    passedChecks,
    failedChecks,
    bySeverity: [
      { severity: 'Critical', count: counts.Critical },
      { severity: 'High', count: counts.High },
      { severity: 'Medium', count: counts.Medium },
      { severity: 'Low', count: counts.Low },
    ],
    byCategory: Array.from(categoryMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    hiddenDiscoveredCount: Math.min(TOTAL_HIDDEN_BUGS, uniqueHiddenRules.size || bugs.length),
  };
}

export function buildRemediationPlan(
  bugs: BugRecord[],
): { phase: string; title: string; items: BugRecord[] }[] {
  const open = bugs.filter((b) => b.status !== 'Resolved');
  const p0 = open.filter((b) => b.severity === 'Critical');
  const p1 = open.filter((b) => b.severity === 'High');
  const p2 = open.filter((b) => b.severity === 'Medium' || b.severity === 'Low');

  return [
    {
      phase: 'Priority 1 — Pricing & Data Blockers',
      title:
        'Fix critical billing, tax drift, promo stacking, and price mismatch defects immediately.',
      items: p0,
    },
    {
      phase: 'Priority 2 — Core Workflow & State Defects',
      title:
        'Resolve sorting, filtering, shipping threshold, postal coercion, badge sync, cancel wipe, and order ID collisions.',
      items: p1,
    },
    {
      phase: 'Priority 3 — Edge Cases, Copy & Accessibility',
      title:
        'Address whitespace search trimming, availability mismatches, reset leaks, and image alt attributes.',
      items: p2,
    },
  ].filter((group) => group.items.length > 0);
}

export function generateMarkdownReport(
  config: ReportConfig,
  bugs: BugRecord[],
  summary: ReportSummary,
  latestScan: ScanRun | null,
): string {
  const timestamp = new Date().toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const lines: string[] = [
    `# ${config.title}`,
    '',
    `**Generated:** ${timestamp}  `,
    config.buildVersion ? `**Build / Release:** ${config.buildVersion}  ` : '',
    config.author ? `**Prepared By:** ${config.author}  ` : '',
    config.environment ? `**Environment:** ${config.environment}  ` : '',
    '**Test Account:** `qa_tester`',
    '',
    '## Executive Summary',
    '',
    '| Metric | Value |',
    '| :--- | ---: |',
    `| Defects Logged | ${summary.totalBugs} |`,
    `| Planted Challenge Coverage | ${summary.hiddenDiscoveredCount} / ${TOTAL_HIDDEN_BUGS} |`,
    `| Open / Active Defects | ${summary.openCount} |`,
    `| Resolved Defects | ${summary.resolvedCount} |`,
    `| Critical | ${summary.critical} |`,
    `| High | ${summary.high} |`,
    `| Medium | ${summary.medium} |`,
    `| Low | ${summary.low} |`,
    summary.scanPassRate !== null
      ? `| Automated Scan Pass Rate | ${summary.scanPassRate}% (${summary.passedChecks}/${summary.totalChecks}) |`
      : '| Automated Scan Pass Rate | Not yet run |',
    '',
  ].filter((line) => line !== undefined);

  if (config.notes.trim()) {
    lines.push('### Release Notes & Context', '', config.notes.trim(), '');
  }

  if (summary.byCategory.length > 0) {
    lines.push('## Defects by Category', '', '| Category | Count |', '| :--- | ---: |');
    for (const row of summary.byCategory) {
      lines.push(`| ${row.category} | ${row.count} |`);
    }
    lines.push('');
  }

  if (latestScan) {
    const filteredResults = config.includePassedChecks
      ? latestScan.results
      : latestScan.results.filter((r) => r.status === 'failed');

    if (filteredResults.length > 0) {
      lines.push(
        '## Automated Test Matrix',
        '',
        '| Suite | Assertion | Result | Duration |',
        '| :--- | :--- | :--- | ---: |',
      );
      for (const r of filteredResults) {
        lines.push(
          `| ${r.suiteName} | ${r.testName} | ${r.status.toUpperCase()} | ${r.durationMs}ms |`,
        );
      }
      lines.push('');
    }
  }

  lines.push('## Detailed Defect Log', '');
  if (bugs.length === 0) {
    lines.push('No defects logged yet matching the active report filters.', '');
  } else {
    for (const bug of bugs) {
      lines.push(`### ${bug.id}: ${bug.title}`);
      lines.push('');
      lines.push(
        `- **Severity:** ${bug.severity}  \n- **Status:** ${bug.status}  \n- **Category:** ${bug.category}  \n- **Route:** ${ROUTE_LABELS[bug.route] || bug.route}  \n- **Selector:** \`${bug.selector || 'N/A'}\`  \n- **Source:** ${bug.source}`,
      );
      lines.push('');
      lines.push(`**Expected:** ${bug.expected}`);
      lines.push(`**Actual:** ${bug.actual}`);
      lines.push('');

      if (config.includeReproSteps && bug.stepsToReproduce.length > 0) {
        lines.push('**Steps to Reproduce:**');
        bug.stepsToReproduce.forEach((step, idx) => {
          lines.push(`${idx + 1}. ${step}`);
        });
        lines.push('');
      }

      if (config.includeEvidence && bug.evidence.trim()) {
        lines.push(`**Evidence:** \`${bug.evidence.trim()}\``, '');
      }

      if (bug.notes.trim()) {
        lines.push(`**QA Notes:** ${bug.notes.trim()}`, '');
      }
    }
  }

  const plan = buildRemediationPlan(bugs);
  if (plan.length > 0) {
    lines.push('## Remediation Priority Plan', '');
    for (const group of plan) {
      lines.push(`### ${group.phase}`);
      lines.push(group.title, '');
      for (const item of group.items) {
        lines.push(`- **${item.id}** (${item.severity}) — ${item.title}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function generateCsvReport(bugs: BugRecord[]): string {
  const headers = [
    'ID',
    'Title',
    'Severity',
    'Status',
    'Category',
    'Route',
    'Selector',
    'Source',
    'Expected',
    'Actual',
    'Steps to Reproduce',
    'Evidence',
    'Notes',
    'Created At',
  ];

  const escapeCsv = (val: string) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = bugs.map((b) =>
    [
      b.id,
      b.title,
      b.severity,
      b.status,
      b.category,
      b.route,
      b.selector,
      b.source,
      b.expected,
      b.actual,
      b.stepsToReproduce.join(' | '),
      b.evidence,
      b.notes,
      b.createdAt,
    ]
      .map(escapeCsv)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
