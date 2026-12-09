import { extractDomainFromUrl, matchesDomainPattern } from '../../../src/shared/domain';

export interface ResolvedTabDomain {
  trackable: boolean;
  domain: string | null;
  skipReason?: 'incognito' | 'restricted' | 'invalid' | 'excluded';
}

export function resolveTrackableTabDomain(params: {
  url?: string;
  incognito?: boolean;
  excludedDomains?: readonly string[];
}): ResolvedTabDomain {
  if (params.incognito) {
    return { trackable: false, domain: null, skipReason: 'incognito' };
  }

  if (!params.url) {
    return { trackable: false, domain: null, skipReason: 'invalid' };
  }

  const extracted = extractDomainFromUrl(params.url);
  if (!extracted.valid || !extracted.domain) {
    return {
      trackable: false,
      domain: null,
      skipReason: extracted.reason ?? 'invalid',
    };
  }

  const excluded = params.excludedDomains ?? [];
  for (const pattern of excluded) {
    if (matchesDomainPattern(extracted.domain, pattern)) {
      return { trackable: false, domain: null, skipReason: 'excluded' };
    }
  }

  return { trackable: true, domain: extracted.domain };
}
