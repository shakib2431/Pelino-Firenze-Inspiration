import { createContext, useContext } from 'react'
import {
  supportedCountries,
  supportedLanguages,
  type CountryCode,
  type SupportedLanguage,
} from './services/localization'

export type RateStatus = 'loading' | 'fresh' | 'fallback' | 'unavailable'
export type LocalizationContextValue = {
  countryCode: CountryCode
  language: SupportedLanguage
  currency: string
  country: typeof supportedCountries[number]
  rateStatus: RateStatus
  displayCurrency: string
  isExchangeRateAvailable: boolean
  countries: typeof supportedCountries
  languages: typeof supportedLanguages
  setCountryCode: (code: CountryCode) => void
  setLanguage: (language: SupportedLanguage) => void
  formatMoney: (amountInr: number | null) => string
}

export const LocalizationContext = createContext<LocalizationContextValue | null>(null)

export function useLocalization(): LocalizationContextValue {
  const value = useContext(LocalizationContext)
  if (!value) throw new Error('useLocalization must be used within LocalizationProvider.')
  return value
}
