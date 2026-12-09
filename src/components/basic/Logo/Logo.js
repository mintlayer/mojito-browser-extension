import { ReactComponent as LogoIcon } from '@Assets/images/logo.svg'
import './Logo.css'

const Logo = () => (
  <div
    className="logoContainer"
    data-testid="logo-container"
  >
    <LogoIcon
      className="logo"
      data-testid="logo"
    />
    <h1
      className="mojitoLettering"
      data-testid="logo-name"
    >
      Mojito
    </h1>
  </div>
)

export default Logo
