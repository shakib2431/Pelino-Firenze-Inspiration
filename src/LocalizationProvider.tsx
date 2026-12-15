import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { changeLanguage } from './i18n'
import { LocalizationContext, type LocalizationContextValue, type RateStatus } from './localization-context'
import {
  browserLocalePreference,
  countryDetectionIsDue,
  detectCountryCode,
  fetchExchangeRates,
  getCountry,
  isRateCacheFresh,
  persistPreferences,
  readCachedRates,
  readPreferences,
  supportedCountries,
  supportedLanguages,
  type CountryCode,
  type ExchangeRates,
  type LocalizationPreferences,
} from './services/localization'
const fallbackRates: ExchangeRates = { rates: { INR: 1 }, fetchedAt: 0 }

export function LocalizationProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<LocalizationPreferences>(readPreferences)
  const [rates, setRates] = useState<ExchangeRates>(() => readCachedRates() || fallbackRates)
  const [rateStatus, setRateStatus] = useState<RateStatus>(() => {
    const cached = readCachedRates()
    return cached ? (isRateCacheFresh(cached) ? 'fresh' : 'fallback') : 'loading'
  })

  useEffect(() => {
    persistPreferences(preferences)
  }, [preferences])

  useEffect(() => {
    changeLanguage(preferences.language)
    document.documentElement.lang = preferences.language
    document.documentElement.dir = preferences.language === 'ar' ? 'rtl' : 'ltr'
  }, [preferences.language])

  const shouldDetectCountry = countryDetectionIsDue(preferences)
  useEffect(() => {
    let active = true
    if (!shouldDetectCountry) return
    const detect = async () => {
      let countryCode: CountryCode | undefined
      try {
        countryCode = await detectCountryCode()
      } catch (error) {
        console.warn('IP country detection failed; using browser locale.', error)
      }
      const browserPreference = countryCode ? {} : browserLocalePreference()
      if (!active) return
      setPreferences((current) => {
        if (current.manualCountry) return current
        const detected = countryCode || browserPreference.countryCode
        const country = detected ? getCountry(detected) : undefined
        return {
          ...current,
          countryCode: country?.code || current.countryCode,
          language: current.manualLanguage
            ? current.language
            : browserPreference.language || country?.defaultLanguage || current.language,
          detectedAt: Date.now(),
        }
      })
    }
    void detect()
    return () => { active = false }
  }, [shouldDetectCountry])

  useEffect(() => {
    let active = true
    const cached = readCachedRates()
    const refresh = async () => {
      try {
        const updated = await fetchExchangeRates()
        if (!active) return
        setRates(updated)
        setRateStatus('fresh')
      } catch (error) {
        console.warn('Exchange rates could not be updated.', error)
        if (active) setRateStatus(cached ? 'fallback' : 'unavailable')
      }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 24 * 60 * 60 * 1000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  const country = getCountry(preferences.countryCode) || supportedCountries[0]
  const currency = country.currency
  const isExchangeRateAvailable = currency === 'INR' || Number.isFinite(rates.rates[currency])
  const displayCurrency = isExchangeRateAvailable ? currency : 'INR'

  const value = useMemo<LocalizationContextValue>(() => ({
    countryCode: preferences.countryCode,
    language: preferences.language,
    currency,
    country,
    rateStatus,
    displayCurrency,
    isExchangeRateAvailable,
    countries: supportedCountries,
    languages: supportedLanguages,
    setCountryCode: (code) => {
      const selected = getCountry(code)
      if (!selected) return
      setPreferences((current) => ({
        ...current,
        countryCode: selected.code,
        language: current.manualLanguage ? current.language : selected.defaultLanguage,
        manualCountry: true,
        detectedAt: Date.now(),
      }))
    },
    setLanguage: (language) => {
      setPreferences((current) => ({ ...current, language, manualLanguage: true }))
    },
    formatMoney: (amountInr) => {
      if (amountInr === null) return ''
      const rate = rates.rates[displayCurrency] || 1
      const locale = `${preferences.language}-${preferences.countryCode}`
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: displayCurrency,
      }).format(amountInr * rate)
    },
  }), [preferences, country, currency, rateStatus, displayCurrency, isExchangeRateAvailable, rates])

  return <LocalizationContext.Provider value={value}>{children}</LocalizationContext.Provider>
}
