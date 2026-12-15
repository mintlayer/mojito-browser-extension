import React, { createContext, useEffect, useState, useContext } from 'react'
import { ExchangeRates, PriceFeed } from '@APIs'
import { AccountContext } from '../AccountProvider/AccountProvider'

const ExchangeRatesContext = createContext()

const REFRESH_INTERVAL = 1000 * 60 * 5 // 5 minutes

const fiat = 'usd'

const ExchangeRatesProvider = ({ value: propValue, children }) => {
  const [exchangeRate, setExchangeRate] = useState({})
  const [yesterdayExchangeRate, setYesterdayExchangeRate] = useState({})
  const [tokenPrices, setTokenPrices] = useState({})
  const { accountID } = useContext(AccountContext)

  useEffect(() => {
    if (!accountID) return
    const default_crypto = ['btc', 'ml']

    const fetchCoinRates = async (crypto) => {
      const requests = [ExchangeRates.getRate, ExchangeRates.getOneDayAgoRate]
      const responses = await Promise.all(
        requests.map((request) => request(crypto, fiat)),
      )
      const [rate, yesterday] = responses.map(
        (response) => JSON.parse(response)[`${crypto}-${fiat}`],
      )

      return { rate, yesterday }
    }

    // Token prices come from the price feed (current USD only, no history),
    // fetched as one batched call. Kept independent from the coin rates so
    // a feed outage cannot take down btc/ml rates, and vice versa: each
    // keeps its last good snapshot on failure.
    const fetchTokenPrices = async () => {
      try {
        // Merge instead of replace: the feed validates values it returns but
        // cannot know the full covered set, so a partial 200 must not wipe
        // prices already on screen.
        const prices = await PriceFeed.getPrices()
        setTokenPrices((prev) => ({ ...prev, ...prices }))
      } catch (error) {
        console.error('Failed to fetch token prices:', error)
      }
    }

    const getData = async () => {
      try {
        // Coins are independent: fetch in parallel instead of 8 sequential
        // round-trips.
        const results = await Promise.all(
          default_crypto.map((crypto) => fetchCoinRates(crypto)),
        )

        const rates = {}
        const yesterdayRates = {}
        default_crypto.forEach((crypto, i) => {
          rates[`${crypto}-${fiat}`] = results[i].rate
          yesterdayRates[`${crypto}-${fiat}`] = results[i].yesterday
        })

        setExchangeRate(rates)
        setYesterdayExchangeRate(yesterdayRates)
      } catch (error) {
        // Keep the last good rates.
        console.error('Failed to fetch exchange rates:', error)
      }
      fetchTokenPrices()
    }
    getData()

    const data = setInterval(getData, REFRESH_INTERVAL)
    return () => clearInterval(data)
  }, [accountID])

  const value = {
    exchangeRate,
    yesterdayExchangeRate,
    tokenPrices,
  }

  return (
    <ExchangeRatesContext.Provider value={propValue || value}>
      {children}
    </ExchangeRatesContext.Provider>
  )
}

export { ExchangeRatesContext, ExchangeRatesProvider }
