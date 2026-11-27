import { useState } from 'react'

import { ChoiceSheet, SettingsRow } from '@ComposedComponents'
import { Appearance } from '@Helpers'

import styles from './SettingsAppearance.module.css'

const Swatch = ({ page, accent }: { page: string; accent: string }) => (
  <span
    className={styles.swatch}
    style={{ background: page }}
  >
    <span
      className={styles.swatchDot}
      style={{ background: accent }}
    />
  </span>
)

const CHOICES = Appearance.APPEARANCES.map((id: string) => {
  const look = Appearance.LOOKS[id as keyof typeof Appearance.LOOKS]
  return {
    id,
    label: look.label,
    description: look.description,
    badge: (
      <Swatch
        page={look.page}
        accent={look.accent}
      />
    ),
  }
})

const SettingsAppearance = () => {
  const [shown, setShown] = useState<string>(() => Appearance.shownAppearance())
  const [open, setOpen] = useState(false)
  const look = Appearance.LOOKS[shown as keyof typeof Appearance.LOOKS]

  return (
    <>
      <SettingsRow
        icon="moon"
        title="Appearance"
        value={look?.label}
        onClick={() => setOpen(true)}
        dataTestId="settings-appearance"
      />
      <ChoiceSheet
        open={open}
        title="Appearance"
        subtitle="Applies across the whole wallet."
        choices={CHOICES}
        selected={shown}
        onPick={(picked) => {
          Appearance.setAppearance(picked)
          setShown(picked)
          setOpen(false)
        }}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

export default SettingsAppearance
