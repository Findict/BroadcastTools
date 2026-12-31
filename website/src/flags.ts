const files = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/*.svg', { eager: true, query: '?url&no-inline', import: 'default' })

const urls = new Map(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url]))

const regions = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })

const special: Record<string, string> = { eu: 'Europe', un: 'United Nations', 'gb-eng': 'England', 'gb-sct': 'Scotland', 'gb-wls': 'Wales', 'gb-nir': 'Northern Ireland', 'es-ct': 'Catalonia', 'es-ga': 'Galicia', 'es-pv': 'Basque Country' }

export const flagUrl = (code: string) => urls.get(code)

export const countryName = (code: string) => special[code] ?? (code.length === 2 ? regions.of(code.toUpperCase()) : undefined) ?? code.toUpperCase()

/** Every country with a flag, by name. */
export const countries = [...urls.keys()]
  .filter((code) => code in special || (code.length === 2 && regions.of(code.toUpperCase()) !== undefined))
  .map((code) => ({ code, name: countryName(code) }))
  .sort((a, b) => a.name.localeCompare(b.name))
