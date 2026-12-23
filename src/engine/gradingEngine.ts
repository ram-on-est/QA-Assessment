import { DEFECT_RULES, type DefectRule } from './defectMatrix';
import type {
  BugDifficulty,
  BugRecord,
  GradedBugItem,
  SubmissionResult,
  TierScoreSummary,
} from '../types';

const TIERS: BugDifficulty[] = ['Easy', 'Medium', 'Hard', 'Super Hard'];

const GENERIC_EXPECTED = 'feature functions as specified without errors.';

function matchRuleForBug(bug: BugRecord, usedRuleIds: Set<string>): DefectRule | null {
  // 1. Direct ruleId match (e.g., from Auto Scanner)
  if (bug.ruleId && !usedRuleIds.has(bug.ruleId)) {
    const exact = DEFECT_RULES.find((r) => r.ruleId === bug.ruleId);
    if (exact) return exact;
  }

  // 2. Fuzzy keyword + route + category match for manually written bug reports
  const haystack = [
    bug.title,
    bug.actual,
    bug.expected,
    bug.evidence,
    bug.selector,
    bug.stepsToReproduce.join(' '),
  ]
    .join(' ')
    .toLowerCase();

  let bestRule: DefectRule | null = null;
  let bestScore = 0;

  for (const rule of DEFECT_RULES) {
    if (usedRuleIds.has(rule.ruleId)) continue;

    let score = 0;
    for (const kw of rule.matchKeywords) {
      if (haystack.includes(kw.toLowerCase())) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }

    if (bug.route === rule.route) score += 1.5;
    if (bug.category === rule.category) score += 1;
    if (bug.selector && bug.selector.trim() === rule.selector) score += 4;

    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  // Minimum confidence threshold so random entries do not earn points
  return bestScore >= 4 ? bestRule : null;
}

function evaluateReportCompleteness(bug: BugRecord, rule: DefectRule): string[] {
  const missing: string[] = [];

  const expClean = bug.expected.trim();
  if (expClean.length < 12 || expClean.toLowerCase() === GENERIC_EXPECTED) {
    missing.push('Expected result');
  }

  if (bug.actual.trim().length < 12) {
    missing.push('Actual result');
  }

  const validSteps = bug.stepsToReproduce.map((s) => s.trim()).filter((s) => s.length >= 6);
  if (validSteps.length < 2) {
    missing.push('Steps to reproduce (need 2+)');
  }

  if (!bug.evidence.trim() && !bug.selector.trim()) {
    missing.push('Evidence or DOM selector');
  }

  if (bug.route !== rule.route) {
    missing.push(`Wrong route (expected ${rule.route})`);
  }

  if (bug.severity !== rule.severity) {
    missing.push(`Severity mismatch (expected ${rule.severity})`);
  }

  return missing;
}

function makeSubmissionSuffix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 8).toUpperCase();
  }
  return Math.random().toString(36).slice(2, 10).toUpperCase();
}

export function gradeAssessmentSubmission(
  bugs: BugRecord[],
  candidateName: string,
  submissionCount = 1,
  sessionId?: string,
): SubmissionResult {
  const usedRuleIds = new Set<string>();
  const items: GradedBugItem[] = [];

  const tierMap: Record<BugDifficulty, TierScoreSummary> = {
    Easy: { difficulty: 'Easy', points: 0, maxPoints: 5, exactCount: 0, partialCount: 0, missedCount: 5 },
    Medium: { difficulty: 'Medium', points: 0, maxPoints: 5, exactCount: 0, partialCount: 0, missedCount: 5 },
    Hard: { difficulty: 'Hard', points: 0, maxPoints: 5, exactCount: 0, partialCount: 0, missedCount: 5 },
    'Super Hard': {
      difficulty: 'Super Hard',
      points: 0,
      maxPoints: 5,
      exactCount: 0,
      partialCount: 0,
      missedCount: 5,
    },
  };

  let exactCount = 0;
  let partialCount = 0;
  let unmatchedCount = 0;
  let totalPoints = 0;

  for (const bug of bugs) {
    const matched = matchRuleForBug(bug, usedRuleIds);

    if (!matched) {
      unmatchedCount += 1;
      items.push({
        bugId: bug.id,
        submittedTitle: bug.title,
        matchedRuleId: null,
        matchedTitle: null,
        difficulty: null,
        points: 0,
        verdict: 'unmatched',
        feedback: 'Did not match an uncredited defect from the 20 planted bugs (0 pts).',
        missingFields: [],
      });
      continue;
    }

    usedRuleIds.add(matched.ruleId);
    const missingFields = evaluateReportCompleteness(bug, matched);
    const tier = tierMap[matched.difficulty];

    if (missingFields.length === 0) {
      exactCount += 1;
      totalPoints += 1;
      tier.points += 1;
      tier.exactCount += 1;
      tier.missedCount -= 1;

      items.push({
        bugId: bug.id,
        submittedTitle: bug.title,
        matchedRuleId: matched.ruleId,
        matchedTitle: matched.bugTitle,
        difficulty: matched.difficulty,
        points: 1,
        verdict: 'exact',
        feedback: 'Exact match with a complete, accurate report (+1.0 pt).',
        missingFields: [],
      });
    } else {
      partialCount += 1;
      totalPoints += 0.5;
      tier.points += 0.5;
      tier.partialCount += 1;
      tier.missedCount -= 1;

      items.push({
        bugId: bug.id,
        submittedTitle: bug.title,
        matchedRuleId: matched.ruleId,
        matchedTitle: matched.bugTitle,
        difficulty: matched.difficulty,
        points: 0.5,
        verdict: 'partial',
        feedback: `Bug found, but report is incomplete (+0.5 pt). Missing: ${missingFields.join(', ')}.`,
        missingFields,
      });
    }
  }

  const missedRuleIds = DEFECT_RULES.filter((r) => !usedRuleIds.has(r.ruleId)).map(
    (r) => r.ruleId,
  );
  const maxPoints = DEFECT_RULES.length; // 20.0
  const uniqueTag = sessionId
    ? `${sessionId.replace(/^SES-/, '').slice(0, 8)}-${makeSubmissionSuffix()}`
    : makeSubmissionSuffix();

  return {
    id: `SUB-${uniqueTag}-${String(submissionCount).padStart(2, '0')}`,
    submittedAt: new Date().toISOString(),
    candidateName: candidateName || 'QA Candidate',
    totalPoints: Math.round(totalPoints * 10) / 10,
    maxPoints,
    percentage: Math.round((totalPoints / maxPoints) * 1000) / 10,
    exactCount,
    partialCount,
    unmatchedCount,
    missedCount: missedRuleIds.length,
    byTier: TIERS.map((t) => tierMap[t]),
    items,
    missedRuleIds,
  };
}
