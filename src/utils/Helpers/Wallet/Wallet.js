const UNNAMED_WALLET = 'Unnamed wallet'

const walletName = (account) => account?.name || UNNAMED_WALLET

export { UNNAMED_WALLET, walletName }
