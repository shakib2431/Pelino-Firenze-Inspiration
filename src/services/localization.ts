export const supportedLanguages = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
  { code: 'ar', name: 'العربية' },
  { code: 'it', name: 'Italiano' },
] as const

export type SupportedLanguage = typeof supportedLanguages[number]['code']

export const supportedCountries = [
  { code: 'IN', name: 'India', currency: 'INR', defaultLanguage: 'en', callingCode: '91' },
  { code: 'US', name: 'United States', currency: 'USD', defaultLanguage: 'en', callingCode: '1' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP', defaultLanguage: 'en', callingCode: '44' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED', defaultLanguage: 'ar', callingCode: '971' },
  { code: 'FR', name: 'France', currency: 'EUR', defaultLanguage: 'fr', callingCode: '33' },
  { code: 'DE', name: 'Germany', currency: 'EUR', defaultLanguage: 'de', callingCode: '49' },
  { code: 'ES', name: 'Spain', currency: 'EUR', defaultLanguage: 'es', callingCode: '34' },
  { code: 'IT', name: 'Italy', currency: 'EUR', defaultLanguage: 'it', callingCode: '39' },
  { code: 'CA', name: 'Canada', currency: 'CAD', defaultLanguage: 'en', callingCode: '1' },
  { code: 'AU', name: 'Australia', currency: 'AUD', defaultLanguage: 'en', callingCode: '61' },
  { code: 'SG', name: 'Singapore', currency: 'SGD', defaultLanguage: 'en', callingCode: '65' },
  { code: 'JP', name: 'Japan', currency: 'JPY', defaultLanguage: 'en', callingCode: '81' },
] as const

export type SupportedCountry = typeof supportedCountries[number]
export type CountryCode = SupportedCountry['code']
export type LocalizationPreferences = {
  countryCode: CountryCode
  language: SupportedLanguage
  manualCountry: boolean
  manualLanguage: boolean
  detectedAt: number
}
export type ExchangeRates = { rates: Record<string, number>; fetchedAt: number }

const preferenceKey = 'pelino-localization-v1'
const ratesKey = 'pelino-inr-rates-v1'
const dayMs = 24 * 60 * 60 * 1000
const defaultPreferences: LocalizationPreferences = {
  countryCode: 'IN',
  language: 'en',
  manualCountry: false,
  manualLanguage: false,
  detectedAt: 0,
}

export function getCountry(code: string): SupportedCountry | undefined {
  return supportedCountries.find((country) => country.code === code)
}

function browserDefaultPreferences(): LocalizationPreferences {
  const preference = browserLocalePreference()
  const country = preference.countryCode ? getCountry(preference.countryCode) : undefined
  return {
    ...defaultPreferences,
    countryCode: country?.code || defaultPreferences.countryCode,
    language: preference.language || country?.defaultLanguage || defaultPreferences.language,
  }
}

export function countryFlag(code: CountryCode): string {
  return String.fromCodePoint(...[...code].map((letter) => 127397 + letter.charCodeAt(0)))
}

export function readPreferences(): LocalizationPreferences {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(preferenceKey) || 'null')
    const fallback = browserDefaultPreferences()
    if (!stored || typeof stored !== 'object') return fallback
    const value = stored as Partial<LocalizationPreferences>
    return {
      countryCode: getCountry(value.countryCode || '')?.code || fallback.countryCode,
      language: supportedLanguages.some(({ code }) => code === value.language)
        ? value.language as SupportedLanguage
        : fallback.language,
      manualCountry: value.manualCountry === true,
      manualLanguage: value.manualLanguage === true,
      detectedAt: typeof value.detectedAt === 'number' && Number.isFinite(value.detectedAt) ? value.detectedAt : 0,
    }
  } catch (error) {
    console.warn('Saved localization preferences could not be read.', error)
    return browserDefaultPreferences()
  }
}

export function persistPreferences(preferences: LocalizationPreferences): void {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify(preferences))
  } catch (error) {
    console.warn('Localization preferences could not be saved.', error)
  }
}

export function readCachedRates(): ExchangeRates | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(ratesKey) || 'null')
    if (!stored || typeof stored !== 'object') return null
    const value = stored as Partial<ExchangeRates>
    if (!value.rates || typeof value.rates !== 'object' || typeof value.fetchedAt !== 'number') return null
    const rates = Object.fromEntries(
      Object.entries(value.rates).filter((entry): entry is [string, number] =>
        typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] > 0),
    )
    if (rates.INR !== 1) return null
    return { rates, fetchedAt: value.fetchedAt }
  } catch (error) {
    console.warn('Saved exchange rates could not be read.', error)
    return null
  }
}

export async function fetchExchangeRates(): Promise<ExchangeRates> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/INR', { signal: controller.signal })
    if (!response.ok) throw new Error(`Exchange-rate service returned ${response.status}.`)
    const payload: unknown = await response.json()
    if (!payload || typeof payload !== 'object') throw new Error('Exchange-rate service returned invalid data.')
    const data = payload as { result?: unknown; base_code?: unknown; rates?: unknown }
    if (data.result !== 'success' || data.base_code !== 'INR' || !data.rates || typeof data.rates !== 'object') {
      throw new Error('Exchange-rate service returned an unsupported response.')
    }
    const rawRates = data.rates as Record<string, unknown>
    const rates = Object.fromEntries(
      Object.entries(rawRates).filter((entry): entry is [string, number] =>
        typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] > 0),
    )
    rates.INR = 1
    const result = { rates, fetchedAt: Date.now() }
    try {
      localStorage.setItem(ratesKey, JSON.stringify(result))
    } catch (error) {
      console.warn('Exchange rates could not be cached.', error)
    }
    return result
  } finally {
    window.clearTimeout(timeout)
  }
}

export function isRateCacheFresh(rates: ExchangeRates): boolean {
  return Date.now() - rates.fetchedAt < dayMs
}

export function browserLocalePreference(): { countryCode?: CountryCode; language?: SupportedLanguage } {
  const locales = navigator.languages?.length ? navigator.languages : [navigator.language]
  let languagePreference: SupportedLanguage | undefined
  for (const locale of locales) {
    const [languagePart, regionPart] = locale.replace('_', '-').split('-')
    const language = supportedLanguages.find(({ code }) => code === languagePart.toLowerCase())?.code
    const countryCode = getCountry((regionPart || '').toUpperCase())?.code
    if (countryCode) return { countryCode, language }
    languagePreference ||= language
  }
  return languagePreference ? { language: languagePreference } : {}
}

export async function detectCountryCode(): Promise<CountryCode | undefined> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetch('https://ipapi.co/json/', { signal: controller.signal })
    if (!response.ok) throw new Error(`Country lookup returned ${response.status}.`)
    const payload: unknown = await response.json()
    if (!payload || typeof payload !== 'object') throw new Error('Country lookup returned invalid data.')
    const code = (payload as { country_code?: unknown }).country_code
    return typeof code === 'string' ? getCountry(code.toUpperCase())?.code : undefined
  } finally {
    window.clearTimeout(timeout)
  }
}

export function countryDetectionIsDue(preferences: LocalizationPreferences): boolean {
  return !preferences.manualCountry
    && (!preferences.detectedAt || Date.now() - preferences.detectedAt >= dayMs)
}
