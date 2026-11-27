import { SettingsRow } from '@ComposedComponents'
import { APP_VERSION } from '@Version'
import { AppInfo } from '@Constants'

const SettingsAbout = () => (
  <>
    <SettingsRow
      icon="info"
      title="Version"
      value={APP_VERSION}
      dataTestId="settings-version"
    />
    <SettingsRow
      icon="shield"
      title="Terms & privacy"
      href={AppInfo.PRIVACY_POLICY_URL}
    />
    <SettingsRow
      icon="mail"
      title="Support"
      href={AppInfo.CONTACT_US_URL}
    />
  </>
)

export default SettingsAbout
