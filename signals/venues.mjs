// Turns raw TABC "pending new licence" rows (data.texas.gov mxm5-tdpj) into MappaIQ pins.
// Usage: node signals/venues.mjs rows.json [since YYYY-MM-DD] > pins.json
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const COUNTIES = new Set(['dallas', 'tarrant', 'collin', 'denton'])
// Permits to drink on site. FB and LH rows are add-ons to one of these, so counting them would list a venue twice.
const PERMITS = { MB: 'Mixed drinks', BG: 'Beer and wine', BE: 'Beer' }
const FIELDS = ['application_id', 'license_type', 'trade_name', 'address', 'city', 'county', 'application_submission_date']

// Some rows repeat the city inside the street field, and many carry a 9-digit zip.
function placeOf(r) {
  const city = r.city.trim()
  const [street] = r.address.split(new RegExp(`,\\s*${city}\\b`, 'i'))
  return `${[street, r.address_2].filter(Boolean).map(s => s.trim()).join(' ')}, ${city}, TX ${(r.zip ?? '').slice(0, 5)}`.trim()
}

export function venuePins(rows, since = '') {
  if (!Array.isArray(rows) || !rows.length) throw new Error('No rows: the download failed or the table is empty')
  const missing = FIELDS.filter(f => !rows.some(r => f in r))
  if (missing.length) throw new Error(`Table changed, missing: ${missing.join(', ')}`)

  const pins = new Map()
  const skipped = []
  for (const r of rows) {
    if (!COUNTIES.has(r.county?.trim().toLowerCase()) || !PERMITS[r.license_type]) continue
    const filed = r.application_submission_date?.slice(0, 10) ?? ''
    if (!r.application_id || !r.trade_name || !r.address || !r.city || !/^\d{4}-\d\d-\d\d$/.test(filed)) {
      skipped.push(r.application_id ?? '(no id)')
      continue
    }
    if (filed < since) continue
    // The owner is left out on purpose: it can be a private person's name.
    pins.set(r.application_id, {
      externalId: `tabc-${r.application_id}`,
      name: r.trade_name.trim(),
      address: placeOf(r),
      customFields: { Permit: PERMITS[r.license_type], Filed: filed, Source: 'TABC pending applications, data.texas.gov' },
    })
  }
  return { pins: [...pins.values()].sort((a, b) => b.customFields.Filed.localeCompare(a.customFields.Filed)), skipped }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { pins, skipped } = venuePins(JSON.parse(readFileSync(process.argv[2], 'utf8')), process.argv[3])
  console.error(`${pins.length} venues, ${skipped.length} skipped for missing data ${skipped.join(' ')}`)
  console.log(JSON.stringify(pins, null, 1))
}
