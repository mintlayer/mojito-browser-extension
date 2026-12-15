import { Eyebrow, Icon, Tag, TokenBadge } from '@BasicComponents'
import type { TokenBadgeSpec } from '../../basic/TokenBadge/TokenBadge'
import BeSheet from '../BeSheet/BeSheet'
import EmptyNote from '../EmptyNote/EmptyNote'

import styles from './SwapTokenSheet.module.css'

interface SwapTokenRow {
  key: string
  badge: TokenBadgeSpec
  name: string
  unlisted: boolean
  caption: string
  balance: string | null
  note: string | null
  selected: boolean
}

interface SwapTokenSection {
  title: string
  rows: SwapTokenRow[]
}

interface SwapTokenSheetProps {
  open: boolean
  title: string
  query: string
  onQuery: (query: string) => void
  sections: SwapTokenSection[]
  emptyNote: string
  onPick: (key: string) => void
  onClose: () => void
}

const SwapTokenSheet = ({
  open,
  title,
  query,
  onQuery,
  sections,
  emptyNote,
  onPick,
  onClose,
}: SwapTokenSheetProps) => (
  <BeSheet
    open={open}
    onClose={onClose}
    title={title}
  >
    <label className={styles.search}>
      <Icon
        name="search"
        size={18}
        color="var(--mo-ink-400)"
        className={styles.searchIcon}
      />
      <input
        className={styles.searchInput}
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder="Symbol or token ID"
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        aria-label="Symbol or token ID"
        data-testid="swap-token-search"
      />
    </label>
    <div className={styles.list}>
      {sections.length === 0 ? (
        <EmptyNote
          title="No tokens found"
          text={emptyNote}
          dataTestId="swap-token-empty"
        />
      ) : (
        sections.map((section) => (
          <section
            key={section.title}
            className={styles.section}
          >
            <div className={styles.label}>
              <Eyebrow>{section.title}</Eyebrow>
            </div>
            {section.rows.map((row) => (
              <button
                key={row.key}
                type="button"
                className={styles.row}
                onClick={() => onPick(row.key)}
                aria-pressed={row.selected}
                data-testid="swap-token-row"
              >
                <TokenBadge {...row.badge} />
                <span className={styles.main}>
                  <span className={styles.name}>
                    <span className={styles.symbol}>{row.name}</span>
                    {row.unlisted && <Tag c="warn">Unlisted</Tag>}
                  </span>
                  <span className={styles.caption}>{row.caption}</span>
                </span>
                <span className={styles.side}>
                  {row.balance !== null && (
                    <span className={styles.balance}>{row.balance}</span>
                  )}
                  {row.note && <span className={styles.note}>{row.note}</span>}
                </span>
                {row.selected && (
                  <Icon
                    name="check"
                    size={19}
                    stroke={2.2}
                    color="var(--mo-accent)"
                  />
                )}
              </button>
            ))}
          </section>
        ))
      )}
    </div>
  </BeSheet>
)

export type { SwapTokenRow, SwapTokenSection }
export default SwapTokenSheet
