import QRCode from 'react-qr-code'
import styles from './QrCode.module.css'

interface QrCodeProps {
  value: string
  size?: number
}

const QrCode = ({ value, size = 168 }: QrCodeProps) => {
  return (
    <div
      className={styles.tile}
      data-testid="qr-code"
    >
      <QRCode
        value={value}
        size={size}
        bgColor="#ffffff"
        fgColor="#0b0a09"
      />
    </div>
  )
}

export default QrCode
