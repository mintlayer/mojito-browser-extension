import styles from './WalletAvatar.module.css'

// One sweep per wallet, as in the mobile wallet: fixed colours, so a wallet
// keeps its swatch when the theme changes.
const SWEEPS = [
  'conic-gradient(from 45deg, #1ebb81 0%, #3dd598 33.333%, #f7931a 66.667%, #1ebb81 100%)',
  'conic-gradient(from 200deg, #3dd598 0%, #1ebb81 33.333%, #0e8f63 66.667%, #3dd598 100%)',
  'conic-gradient(from 320deg, #f7931a 0%, #e8a254 33.333%, #1ebb81 66.667%, #f7931a 100%)',
]

const walletSweep = (variant: number) =>
  SWEEPS[Math.abs(variant) % SWEEPS.length]

const avatarVariantOf = (id: unknown) =>
  String(id ?? '')
    .split('')
    .reduce((sum, char) => sum + char.charCodeAt(0), 0)

interface WalletAvatarProps {
  variant?: number
  size?: number
  radius?: number
}

const WalletAvatar = ({
  variant = 0,
  size = 36,
  radius = 12,
}: WalletAvatarProps) => (
  <div
    className={styles.avatar}
    style={{
      width: size,
      height: size,
      borderRadius: radius,
      background: walletSweep(variant),
    }}
    data-testid="wallet-avatar"
    aria-hidden="true"
  />
)

export { walletSweep, avatarVariantOf }
export default WalletAvatar
