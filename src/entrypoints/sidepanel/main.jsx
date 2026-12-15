import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useContext,
  useRef,
} from 'react'
import ReactDOM from 'react-dom/client'
import {
  MemoryRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router'
import { Mintlayer, ExchangeRates } from '@APIs'
import { ConnectionErrorPopup, Header, TabBar } from '@ComposedComponents'
import { BrandPanel, ErrorBoundary } from '@BasicComponents'
import { DeleteAccount } from '@ContainerComponents'
import { isAbortError } from 'src/utils/Helpers/AbortError/AbortError'
import { isOutage } from 'src/utils/Helpers/ConnectionCheck/ConnectionCheck'
import { applyStoredAppearance } from 'src/utils/Helpers/Appearance/Appearance'

import {
  HomePage,
  CreateAccountPage,
  RestoreAccountPage,
  SetAccountPasswordPage,
  CreateRestorePage,
  DashboardPage,
  SettingsPage,
  StakePage,
  ConnectionPage,
  CreateDelegationPage,
  DelegationStakePage,
  DelegationWithdrawPage,
  LockedBalancePage,
  MessagePage,
  NftPage,
  NftSendPage,
  SignChallengePage,
  RequestSecretHashPage,
  SignInternalTransaction,
  SignExternalTransactionPage,
  SwapPage,
  SignBitcoinTransactionPage,
  ConfirmBtcTransactionPage,
  AddressPage,
  AssetPage,
  TransactionPage,
  SendPage,
  SendAmountPage,
  LegacySendRedirect,
  ActivityPage,
  ReceivePage,
} from '@Pages'

import {
  AccountContext,
  AccountProvider,
  SettingsProvider,
  MintlayerProvider,
  BitcoinProvider,
  ExchangeRatesProvider,
  MintlayerContext,
  SettingsContext,
} from '@Contexts'
import { ML } from '@Cryptos'
import { LocalStorageService } from '@Storage'
import { Browser } from '@Browser'
import { usePageLeaving, useUnlockRoute } from '@Hooks'

import { useOwnPendingRequestListener } from './useOwnPendingRequestListener'
import { useMintlayerClient } from './useMintlayerClient'

import '@Assets/styles/fonts.css'
import '@Assets/styles/constants.css'
import '@Assets/styles/mojito-tokens.css'
import '@Assets/styles/theme.css'
import '@Assets/styles/index.css'

document.title =
  process.env.REACT_APP_WEBSITE_NAME || 'Mojito - A Mintlayer Wallet'

applyStoredAppearance()

const root = ReactDOM.createRoot(document.getElementById('root'))

const isExtendedView =
  window.location.href.includes('wallet.html') ||
  [':300', ':800'].some((port) => window.location.href.includes(port))

if (isExtendedView) {
  document.documentElement.classList.add('extended-view')
}

const { storage, runtime, windows } = Browser

const App = () => {
  const [errorPopupOpen, setErrorPopupOpen] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const {
    logout,
    isAccountUnlocked,
    addresses,
    isExtended,
    removeAccountPopupOpen,
    lockedAt,
  } = useContext(AccountContext)

  // `unlocked` is a route-change snapshot: an in-page auto-lock clears the
  // session (addresses) BETWEEN route changes, so the chrome must react to
  // the live context state too — a locked wallet must not keep rendering
  // as unlocked just because its route has not changed.
  const sessionActive = unlocked && !!addresses
  const { setAllDataFetching, InMemoryAccountProvider, setClient } =
    useContext(MintlayerContext)
  const { networkType } = useContext(SettingsContext)
  const [nextAfterUnlock, setNextAfterUnlock] = useUnlockRoute({
    lockedAt,
    location,
    navigate,
    onLock: () => setAllDataFetching(false),
  })

  const currentMlAddresses = addresses.mlAddresses
  const leaving = usePageLeaving()

  const isConnectionAvailable = async (accountUnlocked) => {
    try {
      const mintlayerResponse = await Mintlayer.getChainTip()
      const exchangeResponse = await ExchangeRates.getRate('ml', 'usd').catch(
        (error) => {
          console.error('Exchange rates unavailable:', error)
          return null
        },
      )
      return !!mintlayerResponse && !!exchangeResponse
    } catch (error) {
      // A network switch calls cancelAllRequests(), which aborts this
      // check's in-flight getChainTip — supersession, not an outage. The
      // next route change re-runs the check; aborts must never lock the
      // wallet out.
      if (isAbortError(error) || leaving.current) return
      if (
        accountUnlocked &&
        (await isOutage(Mintlayer.getChainTip, () => leaving.current))
      ) {
        console.error('Connection check failed:', error)
        setErrorPopupOpen(true)
        setAllDataFetching(false)
        logout()
        navigate('/')
      }
    }
  }

  useMintlayerClient({
    mlAddresses: currentMlAddresses,
    networkType,
    navigate,
    AccountProvider: InMemoryAccountProvider,
    setClient,
  })

  useEffect(() => {
    const asyncInit = async () => {
      await ML.initWasm()
    }
    asyncInit()
  }, [])

  useEffect(() => {
    const accountUnlocked = isAccountUnlocked(true)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUnlocked(accountUnlocked)
    accountUnlocked && isConnectionAvailable(accountUnlocked)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  // Stable handle to the current handlePendingRequest for the listener that
  // is registered once. Only the ref is declared here; the assignment stays
  // after handlePendingRequest is declared (see below).
  const handlePendingRequestRef = useRef()

  // Only THIS window's own key is ever routed; until the mount read below
  // has recorded the window id, the listener routes nothing.
  const ownWindowIdRef = useOwnPendingRequestListener(
    storage,
    handlePendingRequestRef,
  )

  const handledRequestIds = useRef(new Set())

  const handlePendingRequest = (pendingRequest) => {
    // the mount read and the storage.onChanged listener can both observe the
    // same request — only route it once
    if (pendingRequest.requestId) {
      if (handledRequestIds.current.has(pendingRequest.requestId)) return
      handledRequestIds.current.add(pendingRequest.requestId)
    }

    const { action, origin, requestId } = pendingRequest

    // Live lock-state check, NOT the render's `unlocked` snapshot: this
    // handler often fires on the very first render pass (the popup fallback
    // writes the request while the app is still mounting), before the
    // unlock effect has re-rendered. Trusting the snapshot there would
    // queue `nextAfterUnlock` for an account that is already unlocked and
    // nothing would ever navigate — the surface just sits on the dashboard.
    const accountUnlocked = isAccountUnlocked(true)

    // Acknowledge ownership: the background cancels its popup-fallback
    // timer for this requestId once the approval surface has taken the
    // request (locked → the panel shows unlock first, the approval follows
    // here — either way the panel owns it, no popup window is needed).
    // The surface's own window id rides along so the background can
    // arbitrate when both a panel and a popup are showing the request.
    const ackDisplayed = (winId) => {
      if (!isExtended) Browser.holdApprovalPanel(winId)
      Browser.notifyApprovalDisplayed(requestId, winId)
    }
    if (windows?.getCurrent) {
      windows.getCurrent((win) => ackDisplayed(win?.id ?? null))
    } else {
      ackDisplayed(null)
    }

    if (action === 'connect') {
      if (!accountUnlocked) {
        setNextAfterUnlock({
          route: '/connect',
          state: {
            action: 'connect',
            origin,
            requestId,
            request: pendingRequest,
          },
        })
        return
      }

      navigate('/connect', {
        state: {
          action: 'connect',
          origin,
          requestId,
          request: pendingRequest,
        },
      })
    }

    if (action === 'signTransaction') {
      if (pendingRequest.data.chain === 'bitcoin') {
        if (!accountUnlocked) {
          setNextAfterUnlock({
            route: '/wallet/Bitcoin/sign-transaction',
            state: { action: 'signTransaction', request: pendingRequest },
          })
          return
        }
        navigate('/wallet/Bitcoin/sign-transaction', {
          state: { action: 'signTransaction', request: pendingRequest },
        })
      } else {
        if (!accountUnlocked) {
          setNextAfterUnlock({
            route: '/wallet/Mintlayer/sign-external-transaction',
            state: { action: 'signTransaction', request: pendingRequest },
          })
          return
        }
        navigate('/wallet/Mintlayer/sign-external-transaction', {
          state: { action: 'signTransaction', request: pendingRequest },
        })
      }
    }

    if (action === 'signChallenge') {
      if (!accountUnlocked) {
        setNextAfterUnlock({
          route: '/wallet/Mintlayer/sign-challenge',
          state: { action: 'signChallenge', request: pendingRequest },
        })
        return
      }
      navigate('/wallet/Mintlayer/sign-challenge', {
        state: { action: 'signChallenge', request: pendingRequest },
      })
    }

    if (action === 'requestSecretHash') {
      const target = {
        route: '/wallet/Mintlayer/request-secret',
        state: { action, request: pendingRequest },
      }
      if (!accountUnlocked) {
        setNextAfterUnlock(target)
        return
      }
      navigate(target.route, { state: target.state })
    }

    if (action === 'createDelegate') {
      if (!accountUnlocked) {
        setNextAfterUnlock({
          route: '/wallet/Mintlayer/staking/create-delegation',
          state: {
            action: 'createDelegate',
            pool_id: pendingRequest.data.pool_id,
            referral_code: pendingRequest.data.referral_code || '',
          },
        })
        storage.local.remove('pendingRequest', () => {
          if (runtime.lastError) {
            console.error(
              '[Mojito Popup] Error removing pendingRequest:',
              runtime.lastError,
            )
          }
        })
        return
      }

      navigate('/wallet/Mintlayer/staking/create-delegation', {
        state: {
          action: 'createDelegate',
          pool_id: pendingRequest.data.pool_id,
          referral_code: pendingRequest.data.referral_code || '',
        },
      })
      storage.local.remove('pendingRequest', () => {
        if (runtime.lastError) {
          console.error(
            '[Mojito Popup] Error removing pendingRequest:',
            runtime.lastError,
          )
        }
      })
    }
  }

  // keep a stable handle for listeners registered once
  useLayoutEffect(() => {
    handlePendingRequestRef.current = handlePendingRequest
  })

  useEffect(() => {
    let cancelled = false
    if (storage && windows) {
      // Read THIS window's pending request. Approval requests are keyed by
      // window id, so two approval windows can never read (and approve)
      // each other's request. The id is recorded BEFORE the read is issued,
      // in the same synchronous step: that binds the storage.onChanged
      // listener to this window from that point on — a write that landed
      // earlier is seen by this read, one that lands later by the listener.
      windows.getCurrent((win) => {
        if (cancelled || !win) return
        ownWindowIdRef.current = win.id
        const key = `pendingRequest:${win.id}`
        storage.local.get([key], (data) => {
          if (cancelled) return
          const pendingRequest = data?.[key]
          if (pendingRequest) {
            handlePendingRequest(pendingRequest)
          }
        })
      })
    }
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addresses, isAccountUnlocked, navigate])

  useEffect(() => {
    const extendPath = LocalStorageService.getItem('extendPath')
    if (isExtended && extendPath) {
      navigate(extendPath)
      LocalStorageService.removeItem('extendPath')
    }
  }, [isExtended, navigate])

  const popupButtonClickHandler = () => {
    setErrorPopupOpen(false)
  }

  return (
    <>
      {!sessionActive && <BrandPanel />}
      <div className="app-content">
        <Header />
        <main className="App">
          {errorPopupOpen && (
            <ConnectionErrorPopup onClickHandle={popupButtonClickHandler} />
          )}
          {removeAccountPopupOpen && <DeleteAccount />}
          <ErrorBoundary>
            <Routes>
              <Route
                path="/dashboard"
                element={<DashboardPage />}
              />
              <Route
                path="/set-account"
                element={<CreateAccountPage />}
              />
              <Route
                path="/restore-account"
                element={<RestoreAccountPage />}
              />
              <Route
                path="/set-account-password"
                element={
                  <SetAccountPasswordPage nextAfterUnlock={nextAfterUnlock} />
                }
              />
              <Route
                path="/create-restore"
                element={<CreateRestorePage />}
              />
              <Route
                path="/settings"
                element={<SettingsPage unlocked={sessionActive} />}
              />
              <Route
                path="/connect"
                element={<ConnectionPage />}
              />
              <Route
                path="/wallet/:coinType/sign-external-transaction"
                element={<SignExternalTransactionPage />}
              />
              <Route
                path="/wallet/Mintlayer/sign-internal-transaction"
                element={<SignInternalTransaction />}
              />
              <Route
                path="/wallet/Bitcoin/sign-transaction"
                element={<SignBitcoinTransactionPage />}
              />
              <Route
                path="/wallet/:coinType/sign-challenge"
                element={<SignChallengePage />}
              />
              <Route
                path="/wallet/:coinType/request-secret"
                element={<RequestSecretHashPage />}
              />
              <Route
                path="/wallet/:coinType"
                element={
                  <Navigate
                    to="/dashboard"
                    replace
                  />
                }
              />
              <Route
                path="/wallet/:coinType/send-btc-transaction"
                element={<LegacySendRedirect />}
              />
              <Route
                path="/wallet/:coinType/send-btc-transaction/confirm"
                element={<ConfirmBtcTransactionPage />}
              />
              <Route
                path="/wallet/:coinType/send-ml-transaction"
                element={<LegacySendRedirect />}
              />
              <Route
                path="/wallet/:coinType/staking"
                element={
                  <Navigate
                    to="/staking"
                    replace
                  />
                }
              />
              <Route
                path="/staking"
                element={<StakePage />}
              />
              <Route
                path="/wallet/:coinType/staking/:delegationId/add-funds"
                element={<DelegationStakePage />}
              />
              <Route
                path="/wallet/:coinType/staking/:delegationId/withdraw"
                element={<DelegationWithdrawPage />}
              />
              <Route
                path="/wallet/:coinType/staking/create-delegation"
                element={<CreateDelegationPage />}
              />
              <Route
                path="/wallet/:coinType/locked-balance"
                element={<LockedBalancePage />}
              />
              <Route
                path="/wallet/:coinType/sign-message"
                element={<MessagePage />}
              />
              <Route
                path="/wallet/:coinType/nft"
                element={<NftPage />}
              />
              <Route
                path="/wallet/:coinType/nft/:tokenId/send"
                element={<NftSendPage />}
              />
              <Route
                path="/wallet/:coinType/order-swap"
                element={<SwapPage />}
              />
              <Route
                path="/"
                element={<HomePage />}
              />
              <Route
                path="/wallet/:coinType/address"
                element={<AddressPage />}
              />
              <Route
                path="/asset/:id"
                element={<AssetPage />}
              />
              <Route
                path="/activity"
                element={<ActivityPage />}
              />
              <Route
                path="/transaction/:chain/:txid"
                element={<TransactionPage />}
              />
              <Route
                path="/send"
                element={<SendPage />}
              />
              <Route
                path="/send/amount"
                element={<SendAmountPage />}
              />
              <Route
                path="/receive"
                element={<ReceivePage />}
              />
              {/* Safety net: unknown routes land on the Dashboard instead of
                rendering a blank panel. */}
              <Route
                path="*"
                element={
                  <Navigate
                    to="/dashboard"
                    replace
                  />
                }
              />
            </Routes>
          </ErrorBoundary>
        </main>
        {sessionActive && <TabBar />}
      </div>
    </>
  )
}

root.render(
  <React.StrictMode>
    <AccountProvider>
      <SettingsProvider>
        <MintlayerProvider>
          <BitcoinProvider>
            <ExchangeRatesProvider>
              <MemoryRouter>
                <App />
              </MemoryRouter>
            </ExchangeRatesProvider>
          </BitcoinProvider>
        </MintlayerProvider>
      </SettingsProvider>
    </AccountProvider>
  </React.StrictMode>,
)
