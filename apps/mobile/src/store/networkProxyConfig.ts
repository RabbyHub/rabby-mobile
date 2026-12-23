export const NETWORK_PROXY_STORAGE_KEY = '@RabbyNetworkProxyConfig';

export const NETWORK_PROXY_PROTOCOLS = ['http', 'socks5'] as const;
export type NetworkProxyProtocol = (typeof NETWORK_PROXY_PROTOCOLS)[number];

export const NETWORK_PROXY_LINK_TYPES = ['http', 'https', 'ws', 'wss'] as const;
export type NetworkProxyLinkType = (typeof NETWORK_PROXY_LINK_TYPES)[number];

export type NetworkProxyRule = {
  id: string;
  domain: string;
  linkTypes: NetworkProxyLinkType[];
  useProxy: boolean;
};

export type NetworkProxyConfig = {
  enabled: boolean;
  defaultUseProxy: boolean;
  protocol: NetworkProxyProtocol;
  host: string;
  port: number;
  rules: NetworkProxyRule[];
};

export type NetworkProxyRoute = 'disabled' | 'direct' | 'proxy';

export const DEFAULT_NETWORK_PROXY_ENDPOINT = {
  protocol: 'http' as NetworkProxyProtocol,
  host: '127.0.0.1',
  port: 7890,
};

export function createDefaultNetworkProxyConfig(): NetworkProxyConfig {
  return {
    enabled: false,
    defaultUseProxy: true,
    ...DEFAULT_NETWORK_PROXY_ENDPOINT,
    rules: [],
  };
}

export function createNetworkProxyRule(
  overrides: Partial<NetworkProxyRule> = {},
): NetworkProxyRule {
  return {
    id: `rule-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`,
    domain: '',
    linkTypes: [...NETWORK_PROXY_LINK_TYPES],
    useProxy: true,
    ...overrides,
  };
}

export function isNetworkProxyProtocol(
  value: unknown,
): value is NetworkProxyProtocol {
  return (
    typeof value === 'string' &&
    (NETWORK_PROXY_PROTOCOLS as readonly string[]).includes(value)
  );
}

export function isNetworkProxyLinkType(
  value: unknown,
): value is NetworkProxyLinkType {
  return (
    typeof value === 'string' &&
    (NETWORK_PROXY_LINK_TYPES as readonly string[]).includes(value)
  );
}

export function normalizeNetworkProxyHost(value: string) {
  return value.trim().toLowerCase().replace(/\.$/, '');
}

function isValidIPv4(host: string) {
  const parts = host.split('.');
  if (parts.length !== 4) {
    return false;
  }
  return parts.every(part => {
    if (!/^\d{1,3}$/.test(part)) {
      return false;
    }
    const value = Number(part);
    return value >= 0 && value <= 255;
  });
}

function isValidHostname(host: string) {
  if (!host || host.length > 253) {
    return false;
  }
  const labels = host.split('.');
  return labels.every(label => {
    if (!label || label.length > 63) {
      return false;
    }
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) {
      return false;
    }
    return true;
  });
}

export function isValidNetworkProxyHost(value: string) {
  const host = normalizeNetworkProxyHost(value);
  if (!host || host.length > 253) {
    return false;
  }
  if (
    host.includes(':') ||
    host.includes('/') ||
    host.includes('://') ||
    /\s/.test(host)
  ) {
    return false;
  }

  if (isValidIPv4(host)) {
    return true;
  }

  // All-numeric hosts that look like an IPv4 address are invalid when any
  // octet is out of range. A bare numeric hostname is not useful here.
  if (/^[\d.]+$/.test(host)) {
    return false;
  }

  return isValidHostname(host);
}

export function isValidNetworkProxyPort(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 65535
  );
}

export function isValidNetworkProxyDomainPattern(value: string) {
  const domain = normalizeNetworkProxyHost(value);
  if (!domain) {
    return false;
  }
  if (domain.startsWith('*.')) {
    const suffix = domain.slice(2);
    if (!suffix || suffix.includes('*')) {
      return false;
    }
    // Require a registrable-looking suffix for wildcards, and never treat an
    // IP literal as a wildcard domain.
    if (!suffix.includes('.') || isValidIPv4(suffix)) {
      return false;
    }
    return isValidNetworkProxyHost(suffix);
  }
  if (domain.includes('*')) {
    return false;
  }
  return isValidNetworkProxyHost(domain);
}

export function matchNetworkProxyDomain(domainPattern: string, host: string) {
  const pattern = normalizeNetworkProxyHost(domainPattern);
  const normalizedHost = normalizeNetworkProxyHost(host);
  if (!pattern || !normalizedHost) {
    return false;
  }

  if (pattern.startsWith('*.')) {
    const suffix = pattern.slice(1); // ".example.com"
    return (
      normalizedHost.length > suffix.length && normalizedHost.endsWith(suffix)
    );
  }

  return normalizedHost === pattern;
}

function normalizeLinkTypes(value: unknown): NetworkProxyLinkType[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const incoming = new Set(
    value.filter(isNetworkProxyLinkType) as NetworkProxyLinkType[],
  );
  return NETWORK_PROXY_LINK_TYPES.filter(type => incoming.has(type));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function normalizeRule(
  raw: unknown,
  index: number,
  usedIds: Set<string>,
): NetworkProxyRule | null {
  const record = asRecord(raw);
  if (!record) {
    return null;
  }

  const domain =
    typeof record.domain === 'string'
      ? normalizeNetworkProxyHost(record.domain)
      : '';
  const linkTypes = normalizeLinkTypes(record.linkTypes);
  if (!isValidNetworkProxyDomainPattern(domain) || linkTypes.length === 0) {
    return null;
  }

  let id =
    typeof record.id === 'string' && record.id.trim()
      ? record.id.trim()
      : `rule-${index + 1}`;
  if (usedIds.has(id)) {
    let suffix = 2;
    while (usedIds.has(`${id}-${suffix}`)) {
      suffix += 1;
    }
    id = `${id}-${suffix}`;
  }
  usedIds.add(id);

  return {
    id,
    domain,
    linkTypes,
    useProxy: typeof record.useProxy === 'boolean' ? record.useProxy : true,
  };
}

export function normalizeStoredNetworkProxyConfig(
  raw: unknown,
): NetworkProxyConfig {
  const record = asRecord(raw);
  if (!record) {
    return createDefaultNetworkProxyConfig();
  }

  const protocol = isNetworkProxyProtocol(record.protocol)
    ? record.protocol
    : DEFAULT_NETWORK_PROXY_ENDPOINT.protocol;
  const rawHost =
    typeof record.host === 'string'
      ? record.host
      : DEFAULT_NETWORK_PROXY_ENDPOINT.host;
  const host = isValidNetworkProxyHost(rawHost)
    ? normalizeNetworkProxyHost(rawHost)
    : DEFAULT_NETWORK_PROXY_ENDPOINT.host;
  const port = isValidNetworkProxyPort(record.port)
    ? record.port
    : DEFAULT_NETWORK_PROXY_ENDPOINT.port;

  const usedIds = new Set<string>();
  const rules = Array.isArray(record.rules)
    ? record.rules
        .map((rule, index) => normalizeRule(rule, index, usedIds))
        .filter((rule): rule is NetworkProxyRule => Boolean(rule))
    : [];

  return {
    enabled: typeof record.enabled === 'boolean' ? record.enabled : false,
    defaultUseProxy:
      typeof record.defaultUseProxy === 'boolean'
        ? record.defaultUseProxy
        : true,
    protocol,
    host,
    port,
    rules,
  };
}

export function parsePersistedNetworkProxyConfig(
  raw: string | null | undefined,
): NetworkProxyConfig {
  if (!raw) {
    return createDefaultNetworkProxyConfig();
  }
  try {
    const parsed = JSON.parse(raw);
    const record = asRecord(parsed);
    if (!record) {
      return createDefaultNetworkProxyConfig();
    }
    // zustand persist stores the config under `state`. Accept a bare config as
    // well so native and JS can share the same parser for diagnostics.
    return normalizeStoredNetworkProxyConfig(asRecord(record.state) ?? record);
  } catch {
    return createDefaultNetworkProxyConfig();
  }
}

export function validateNetworkProxyConfig(input: unknown): {
  valid: boolean;
  errors: string[];
  config: NetworkProxyConfig | null;
} {
  const record = asRecord(input);
  if (!record) {
    return {
      valid: false,
      errors: ['Invalid network proxy configuration.'],
      config: null,
    };
  }

  const errors: string[] = [];
  const protocol = isNetworkProxyProtocol(record.protocol)
    ? record.protocol
    : null;
  if (!protocol) {
    errors.push('Protocol must be HTTP or SOCKS5.');
  }

  const rawHost = typeof record.host === 'string' ? record.host : '';
  const trimmedHost = rawHost.trim();
  if (trimmedHost.includes(':')) {
    errors.push('IPv6 addresses are not supported yet.');
  } else if (!isValidNetworkProxyHost(trimmedHost)) {
    errors.push('Enter a valid proxy hostname or IPv4 address.');
  }

  const port = record.port;
  const parsedPort =
    typeof port === 'number'
      ? port
      : typeof port === 'string' && /^\d+$/.test(port.trim())
      ? Number(port.trim())
      : NaN;
  if (!isValidNetworkProxyPort(parsedPort)) {
    errors.push('Port must be an integer between 1 and 65535.');
  }

  const usedIds = new Set<string>();
  const rules: NetworkProxyRule[] = [];
  if (record.rules !== undefined && !Array.isArray(record.rules)) {
    errors.push('Rules must be a list.');
  }

  (Array.isArray(record.rules) ? record.rules : []).forEach(
    (rawRule, index) => {
      const rule = asRecord(rawRule);
      const label = `Rule ${index + 1}`;
      if (!rule) {
        errors.push(`${label}: invalid rule.`);
        return;
      }

      const domain =
        typeof rule.domain === 'string'
          ? normalizeNetworkProxyHost(rule.domain)
          : '';
      if (!isValidNetworkProxyDomainPattern(domain)) {
        errors.push(
          `${label}: enter an exact domain or wildcard like *.example.com.`,
        );
      }

      const linkTypes = normalizeLinkTypes(rule.linkTypes);
      const rawLinkTypes = Array.isArray(rule.linkTypes) ? rule.linkTypes : [];
      if (
        linkTypes.length === 0 ||
        rawLinkTypes.some(type => !isNetworkProxyLinkType(type))
      ) {
        errors.push(`${label}: select at least one valid link type.`);
      }

      if (typeof rule.useProxy !== 'boolean') {
        errors.push(`${label}: choose whether this rule uses the proxy.`);
      }

      const id =
        typeof rule.id === 'string' && rule.id.trim()
          ? rule.id.trim()
          : `rule-${index + 1}`;
      if (usedIds.has(id)) {
        errors.push(`${label}: duplicate rule id.`);
      }
      usedIds.add(id);

      rules.push({
        id,
        domain,
        linkTypes,
        useProxy: typeof rule.useProxy === 'boolean' ? rule.useProxy : true,
      });
    },
  );

  if (errors.length > 0 || !protocol) {
    return { valid: false, errors, config: null };
  }

  return {
    valid: true,
    errors: [],
    config: {
      enabled: typeof record.enabled === 'boolean' ? record.enabled : false,
      defaultUseProxy:
        typeof record.defaultUseProxy === 'boolean'
          ? record.defaultUseProxy
          : true,
      protocol,
      host: normalizeNetworkProxyHost(trimmedHost),
      port: parsedPort,
      rules,
    },
  };
}

export function resolveNetworkProxyRoute(
  config: NetworkProxyConfig,
  target: { linkType: NetworkProxyLinkType; host: string },
): NetworkProxyRoute {
  if (
    !config.enabled ||
    !isNetworkProxyProtocol(config.protocol) ||
    !isValidNetworkProxyHost(config.host) ||
    !isValidNetworkProxyPort(config.port)
  ) {
    return 'disabled';
  }

  const rule = config.rules.find(
    candidate =>
      candidate.linkTypes.includes(target.linkType) &&
      matchNetworkProxyDomain(candidate.domain, target.host),
  );
  const useProxy = rule ? rule.useProxy : config.defaultUseProxy;
  return useProxy ? 'proxy' : 'direct';
}

export function serializeNetworkProxyConfig(config: NetworkProxyConfig) {
  return JSON.stringify(config);
}

export function cloneNetworkProxyConfig(
  config: NetworkProxyConfig,
): NetworkProxyConfig {
  return {
    ...config,
    rules: config.rules.map(rule => ({
      ...rule,
      linkTypes: [...rule.linkTypes],
    })),
  };
}
