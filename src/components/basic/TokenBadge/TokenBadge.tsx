import { ReactComponent as MarkSvg } from '@Assets/images/logo.svg'

import styles from './TokenBadge.module.css'

interface TokenBadgeSpec {
  color: string
  label: string | null
  mark: boolean
}

interface TokenBadgeProps extends TokenBadgeSpec {
  size?: 'chip' | 'row' | 'hero'
  gradient?: boolean
}

const SIZES = {
  chip: { box: 30, mark: 13, under: 7 },
  row: { box: 40, mark: 17, under: 9 },
  hero: { box: 52, mark: 22, under: 12 },
}

const MARK_ASPECT = 16.192 / 16

const LABELS = { chip: 'labelChip', row: 'label', hero: 'labelHero' }

const ML_COLOR = 'var(--mo-chain-ml)'
const ML_GRADIENT = `linear-gradient(135deg, ${ML_COLOR}, var(--mo-chain-ml-light))`

// The mobile wallet's badge for a holding: Bitcoin gets its sign, Mintlayer
// the bare mark, and a token its ticker. Unlike the mobile badge a token
// carries no Mintlayer mark: the official logo stays on the native coin, so a
// token ticketed "ML" can never pass for it.
const badgeOfAsset = ({
  symbol,
  type,
}: {
  symbol: string
  type?: string
}): TokenBadgeSpec => {
  if (type !== 'token' && symbol === 'BTC') {
    return { color: 'var(--mo-chain-btc)', label: '₿', mark: false }
  }
  if (type !== 'token' && symbol === 'ML') {
    return { color: 'var(--mo-chain-ml)', label: null, mark: true }
  }
  return {
    color: 'var(--mo-chain-ml)',
    label: (symbol || '?').slice(0, 3),
    mark: false,
  }
}

const TokenBadge = ({
  color,
  label,
  mark,
  size = 'row',
  gradient = false,
}: TokenBadgeProps) => {
  const { box, mark: alone, under } = SIZES[size]
  const markHeight = label === null ? alone : under
  const background = gradient && color === ML_COLOR ? ML_GRADIENT : color
  return (
    <div
      className={styles.circle}
      style={{ width: box, height: box, background }}
      data-testid="token-badge"
      aria-hidden="true"
    >
      {label !== null && <span className={styles[LABELS[size]]}>{label}</span>}
      {mark && (
        <MarkSvg
          className={styles.mark}
          width={markHeight * MARK_ASPECT}
          height={markHeight}
        />
      )}
    </div>
  )
}

export { badgeOfAsset }
export type { TokenBadgeSpec }
export default TokenBadge
