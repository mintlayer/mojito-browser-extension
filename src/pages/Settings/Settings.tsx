import { Settings } from '@ContainerComponents'
import { PageWrapper } from '@BasicComponents'
import styles from './Settings.module.css'

interface SettingsPageProps {
  unlocked?: boolean
}

const SettingsPage = ({ unlocked }: SettingsPageProps) => {
  const groups = [
    {
      title: 'General',
      key: 'general',
      visible: true,
      rows: [
        <Settings.SettingsAppearance key="appearance" />,
        <Settings.SettingsTestnet key="network" />,
      ],
    },
    {
      title: 'Security',
      key: 'security',
      visible: unlocked,
      rows: [
        <Settings.SettingsPasskey key="passkey" />,
        <Settings.SettingsLock key="lock" />,
        <Settings.SettingsHideBalances key="hide-balances" />,
      ],
    },
    {
      title: 'Wallet',
      key: 'wallet',
      visible: true,
      rows: [
        ...(unlocked
          ? [
              <Settings.SettingsBackup key="backup" />,
              <Settings.SettingsDelete key="delete" />,
            ]
          : []),
        <Settings.SettingsConnections key="connections" />,
      ],
    },
    {
      title: 'About',
      key: 'about',
      visible: true,
      rows: [<Settings.SettingsAbout key="about" />],
    },
  ]

  const sectionsOf = (list: typeof groups) =>
    list.map((group) =>
      group.visible ? (
        <Settings.SettingsSection
          key={group.key}
          title={group.title}
        >
          {group.rows}
        </Settings.SettingsSection>
      ) : null,
    )

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={styles.wrapper}
        data-testid="settings-page"
      >
        <h1 className={styles.title}>Settings</h1>
        <div
          className={styles.column}
          data-testid="settings-column"
        >
          {sectionsOf(groups.slice(0, 2))}
        </div>
        <div
          className={styles.column}
          data-testid="settings-column"
        >
          {sectionsOf(groups.slice(2))}
        </div>
      </div>
    </PageWrapper>
  )
}

export default SettingsPage
