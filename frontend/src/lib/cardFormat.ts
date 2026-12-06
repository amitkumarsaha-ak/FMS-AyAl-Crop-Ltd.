const LEGAL_SUFFIXES = new Set([
  'plc',
  'ltd',
  'ltd.',
  'limited',
  'pvt',
  'pvt.',
  '(pvt.)',
  '(pvt)',
  'inc',
  'inc.',
  'corp',
  'corp.',
  '&',
]);

/** Derive the short uppercase prefix for a company's visitor cards. */
export function getCompanyCardPrefix(companyName: string): string {
  const words = companyName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'CARD';
  if (words.length === 1) return words[0].toUpperCase();

  const meaningful = words.filter((w) => !LEGAL_SUFFIXES.has(w.toLowerCase()));
  const source = meaningful.length > 0 ? meaningful : words;
  return source.map((w) => w.replace(/[^a-zA-Z0-9]/g, '').charAt(0).toUpperCase()).join('') || 'CARD';
}

/** Format a company visitor card label with a zero-padded sequence starting at 01. */
export function formatCompanyCardLabel(companyName: string, sequenceNumber: number): string {
  const prefix = getCompanyCardPrefix(companyName);
  const num = String(sequenceNumber).padStart(2, '0');
  return `${prefix} -${num}`;
}
