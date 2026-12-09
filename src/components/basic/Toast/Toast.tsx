import styles from './Toast.module.css'

interface ToastProps {
  message: string
}

const Toast = ({ message }: ToastProps) => (
  <div className={styles.layer}>
    <p
      className={styles.pill}
      role="status"
      data-testid="toast"
    >
      {message}
    </p>
  </div>
)

export default Toast
