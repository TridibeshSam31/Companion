import { matchesDomainPattern } from '@shared/domain';
import type {
  ActivityCategory,
  ActivityClassification,
  ClassificationSource,
  DomainRule,
} from '@shared/types';

export interface ResolvedClassification {
  category: ActivityCategory;
  source: ClassificationSource;
  confidence: number;
  displayName?: string;
}

/**
 * Illustrative default domain suggestions only.
 * Always overridden by explicit user classifications and user-defined domain rules.
 * Applications never receive inferred defaults so we never assume an app is productive by name.
 */
export const ILLUSTRATIVE_DOMAIN_DEFAULTS: ReadonlyArray<{
  pattern: string;
  displayName: string;
  category: ActivityCategory;
}> = [
  { pattern: 'github.com', displayName: 'GitHub', category: 'learning' },
  { pattern: 'stackoverflow.com', displayName: 'Stack Overflow', category: 'learning' },
  { pattern: 'developer.mozilla.org', displayName: 'MDN Web Docs', category: 'learning' },
  { pattern: 'learn.microsoft.com', displayName: 'Microsoft Learn', category: 'learning' },
  { pattern: 'docs.google.com', displayName: 'Google Docs', category: 'productive' },
  { pattern: 'youtube.com', displayName: 'YouTube', category: 'entertainment' },
  { pattern: 'linkedin.com', displayName: 'LinkedIn', category: 'communication' },
] as const;

export function formatDomainDisplayName(domain: string): string {
  const defaultMatch = ILLUSTRATIVE_DOMAIN_DEFAULTS.find((d) =>
    matchesDomainPattern(domain, d.pattern)
  );
  if (defaultMatch) {
    return defaultMatch.displayName;
  }
  return domain;
}

/**
 * Classification Priority (Part 8B):
 * 1. Explicit user-defined override (`activity_classifications` with `user_override` or `user_rule`)
 * 2. Matching `domain_rules` entry
 * 3. Illustrative default domain rule (only for well-known domains; apps never guessed)
 * 4. `unknown` when uncertain
 */
export function resolveTargetClassification(params: {
  targetType: 'domain' | 'application';
  targetIdentifier: string;
  classifications: readonly ActivityClassification[];
  domainRules: readonly DomainRule[];
}): ResolvedClassification {
  const cleanId = params.targetIdentifier.trim().toLowerCase();

  // 1. Explicit user override / classification entry
  const direct = params.classifications.find(
    (item) =>
      item.targetType === params.targetType &&
      item.targetIdentifier.toLowerCase() === cleanId
  );
  if (direct) {
    return {
      category: direct.category,
      source: direct.classificationSource,
      confidence: direct.confidence,
    };
  }

  // 2. Domain rules (enabled or disabled rules still carry user-chosen category)
  if (params.targetType === 'domain') {
    const exactRule = params.domainRules.find(
      (rule) => rule.domainPattern.toLowerCase() === cleanId
    );
    if (exactRule) {
      return {
        category: exactRule.category,
        source: 'user_rule',
        confidence: 1.0,
        displayName: exactRule.displayName,
      };
    }

    const patternRule = params.domainRules.find((rule) =>
      matchesDomainPattern(cleanId, rule.domainPattern)
    );
    if (patternRule) {
      return {
        category: patternRule.category,
        source: 'user_rule',
        confidence: 0.95,
        displayName: patternRule.displayName,
      };
    }

    // 3. Illustrative default domain suggestion (never applied to applications)
    const defaultRule = ILLUSTRATIVE_DOMAIN_DEFAULTS.find((rule) =>
      matchesDomainPattern(cleanId, rule.pattern)
    );
    if (defaultRule) {
      return {
        category: defaultRule.category,
        source: 'default_rule',
        confidence: 0.7,
        displayName: defaultRule.displayName,
      };
    }
  }

  // 4. Unknown when uncertain
  return {
    category: 'unknown',
    source: 'unknown',
    confidence: 0,
  };
}
