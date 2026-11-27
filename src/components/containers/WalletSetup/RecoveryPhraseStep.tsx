import { useVeil } from '@Hooks'
import { SecurityNote, SeedPhrasePanel, StepScreen } from '@ComposedComponents'

import styles from './WalletSetup.module.css'

interface RecoveryPhraseStepProps {
  words: string[]
  total: number
  current: number
  onDone: () => void
}

const RecoveryPhraseStep = ({
  words,
  total,
  current,
  onDone,
}: RecoveryPhraseStepProps) => {
  const { revealed, reveal } = useVeil()
  const count = words.length || 12

  return (
    <StepScreen
      total={total}
      current={current}
      title="Secret recovery phrase"
      subtitle={`Write these ${count} words down in order and keep them offline. They are the only way to restore this wallet.`}
      actionLabel="I saved my phrase"
      actionDisabled={!revealed}
      actionTestId="recovery-phrase-saved"
      beforeAction={
        <SecurityNote text="Mojito can never recover this phrase for you." />
      }
      onSubmit={onDone}
      dataTestId="recovery-phrase-step"
    >
      <div className={styles.panel}>
        <SeedPhrasePanel
          words={words}
          revealed={revealed}
          onReveal={reveal}
        />
      </div>
    </StepScreen>
  )
}

export default RecoveryPhraseStep
