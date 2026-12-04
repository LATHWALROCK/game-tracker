/**
 * Normalizes title string for fuzzy comparison across platforms.
 * Strips accents, trademarks, platform suffixes, and converts roman numerals in parts.
 */
export function normalizeTitle(title) {
  if (!title) return ''
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[™®©:]/g, '')
    .replace(/\b(ps4|ps5|playstation\s*5|playstation\s*4|edition|remastered|director'?s cut)\b/gi, '')
    .replace(/part\s+([0-9]+)/gi, (_, n) => `part ${n}`)
    .replace(/part\s+(i+)/gi, (_, r) => `part ${r.length}`)
    .replace(/[^a-z0-9]/g, '')
    .trim()
}
