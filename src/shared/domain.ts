const RESTRICTED_PROTOCOLS = new Set([
  'chrome:',
  'chrome-extension:',
  'edge:',
  'about:',
  'file:',
  'view-source:',
  'devtools:',
  'javascript:',
  'data:',
  'blob:',
  'moz-extension:',
]);

export interface DomainExtractionResult {
  valid: boolean;
  domain: string | null;
  reason?: 'restricted' | 'invalid';
}

export function normalizeDomainHostname(hostname: string): string {
  let clean = hostname.trim().toLowerCase();
  if (clean.endsWith('.')) {
    clean = clean.slice(0, -1);
  }
  if (clean.startsWith('www.') && clean.length > 4) {
    clean = clean.slice(4);
  }
  return clean;
}

export function isValidNormalizedDomain(domain: string): boolean {
  if (!domain || domain.length > 253) {
    return false;
  }
  if (
    domain.includes('/') ||
    domain.includes('?') ||
    domain.includes('#') ||
    domain.includes(':') ||
    domain.includes(' ')
  ) {
    return false;
  }
  // Allow localhost or standard domain hostnames (e.g., github.com, docs.google.com)
  if (domain === 'localhost') {
    return true;
  }
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
    domain
  );
}

/**
 * Extracts normalized hostname/domain only from a URL.
 * Intentionally discards paths, query parameters, fragments, and credentials.
 */
export function extractDomainFromUrl(rawUrl: string): DomainExtractionResult {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, domain: null, reason: 'invalid' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, domain: null, reason: 'invalid' };
  }

  if (RESTRICTED_PROTOCOLS.has(parsed.protocol)) {
    return { valid: false, domain: null, reason: 'restricted' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, domain: null, reason: 'restricted' };
  }

  const normalized = normalizeDomainHostname(parsed.hostname);
  if (!isValidNormalizedDomain(normalized)) {
    return { valid: false, domain: null, reason: 'invalid' };
  }

  return { valid: true, domain: normalized };
}

export function matchesDomainPattern(domain: string, pattern: string): boolean {
  const cleanDomain = normalizeDomainHostname(domain);
  const cleanPattern = normalizeDomainHostname(pattern);
  if (!cleanDomain || !cleanPattern) {
    return false;
  }
  if (cleanPattern.startsWith('*.')) {
    const suffix = cleanPattern.slice(2);
    return cleanDomain === suffix || cleanDomain.endsWith(`.${suffix}`);
  }
  return cleanDomain === cleanPattern;
}
