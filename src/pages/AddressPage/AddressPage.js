import { useState, useContext } from 'react'
import { Link, useParams } from 'react-router'
import { AddressList, PopUp } from '@ComposedComponents'
import { Button, PageWrapper } from '@BasicComponents'
import { Wallet } from '@ContainerComponents'
import { ReactComponent as IconQr } from '@Assets/images/icons-qr.svg'
import { ReactComponent as IconSearch } from '@Assets/images/icon-search.svg'
import { AccountContext, MintlayerContext, BitcoinContext } from '@Contexts'
import styles from './AddressPage.module.css'

const AddressPage = () => {
  const { accountID, recoveryPhraseVerified, recoveryPhraseVerifiedAccountID } =
    useContext(AccountContext)
  const {
    unusedAddresses: mintlayerUnusedAddresses,
    addressData: mlAddressData,
  } = useContext(MintlayerContext)
  const {
    unusedAddresses: bitcoinUnusedAddresses,
    formatedAddresses: btcFormatedAddresses,
  } = useContext(BitcoinContext)
  const [search, setSearch] = useState('')
  const [openShowAddress, setOpenShowAddress] = useState(false)
  const { coinType } = useParams()

  const isBitcoin = coinType === 'Bitcoin'
  const ticker = isBitcoin ? 'BTC' : 'ML'

  const addressCount = isBitcoin
    ? btcFormatedAddresses?.length || 0
    : mlAddressData?.length || 0

  const bitcoinAddress = bitcoinUnusedAddresses?.receivingAddress || ''

  const requiredAddress =
    coinType === 'Mintlayer'
      ? mintlayerUnusedAddresses?.receive || ''
      : bitcoinAddress

  if (
    accountID &&
    (recoveryPhraseVerified !== true ||
      recoveryPhraseVerifiedAccountID !== accountID)
  ) {
    return (
      <PageWrapper>
        <div
          className={styles.page}
          role="status"
        >
          <h2 className={styles.title}>Back up your wallet first</h2>
          <p>
            Verify that you have safely backed up your recovery phrase before
            receiving funds. Your wallet remains usable for other actions.
          </p>
          <Link to="/settings">Review wallet backup in Settings</Link>
        </div>
      </PageWrapper>
    )
  }

  return (
    <PageWrapper>
      <div className={styles.page}>
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <Button
              extraStyleClasses={[styles.qrButton]}
              onClickHandle={() => setOpenShowAddress(true)}
            >
              <IconQr />
            </Button>
            <div className={styles.headerInfo}>
              <h2 className={styles.title}>Receive address</h2>
              <span className={styles.subtitle}>
                {ticker} {addressCount} addresses
              </span>
            </div>
          </div>
          <div className={styles.searchWrapper}>
            <IconSearch className={styles.searchIcon} />
            <input
              type="text"
              placeholder="Search address or token id"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={styles.searchInput}
              id="address-search-input"
            />
          </div>
        </div>

        <AddressList search={search} />

        {openShowAddress && (
          <PopUp setOpen={setOpenShowAddress}>
            <Wallet.ShowAddress address={requiredAddress}></Wallet.ShowAddress>
          </PopUp>
        )}
      </div>
    </PageWrapper>
  )
}

export default AddressPage
