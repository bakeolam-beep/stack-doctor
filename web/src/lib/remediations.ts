export type RemediationFix = {
  nginx: string;
  caddy: string;
  cloudflare: string;
  risk: string;
};

export const REMEDIATIONS: Record<string, RemediationFix> = {
  'strict-transport-security': {
    risk: 'High (Vulnerable to SSL-stripping man-in-the-middle attacks).',
    nginx: 'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
    caddy: 'header Strict-Transport-Security "max-age=31536000; includeSubDomains"',
    cloudflare: 'SSL/TLS -> Edge Certificates -> Enable HSTS (max-age: 1 year).',
  },
  'content-security-policy': {
    risk: 'High (No mitigation against Cross-Site Scripting / XSS).',
    nginx: `add_header Content-Security-Policy "default-src 'self';" always;`,
    caddy: `header Content-Security-Policy "default-src 'self';"`,
    cloudflare: 'Rules -> Transform Rules -> Modify Response Header -> Set CSP.',
  },
  'x-content-type-options': {
    risk: 'Medium (Browsers may MIME-sniff responses, leading to XSS).',
    nginx: 'add_header X-Content-Type-Options "nosniff" always;',
    caddy: 'header X-Content-Type-Options "nosniff"',
    cloudflare: 'Rules -> Transform Rules -> Modify Response Header -> Set nosniff.',
  },
  'x-frame-options': {
    risk: 'Medium (Vulnerable to Clickjacking).',
    nginx: 'add_header X-Frame-Options "SAMEORIGIN" always;',
    caddy: 'header X-Frame-Options "SAMEORIGIN"',
    cloudflare: 'Rules -> Transform Rules -> Modify Response Header -> Set SAMEORIGIN.',
  },
};
