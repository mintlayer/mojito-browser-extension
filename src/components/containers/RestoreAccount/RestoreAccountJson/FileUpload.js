import { useRef, useState } from 'react'

import { Icon } from '@BasicComponents'
import { AppInfo } from '@Constants'

import { isValidBackup } from './validateBackup'

import styles from './FileUpload.module.css'

const MAX_SIZE_KB = AppInfo.MAX_UPLOAD_FILE_SIZE / 1024

const ERRORS = {
  tooLarge: `The file size exceeds the maximum limit of ${MAX_SIZE_KB} KB.`,
  invalidShape:
    'The JSON file does not contain all required keys or has invalid values.',
  invalidJson: 'Invalid JSON file.',
  readFailed: 'Error reading the file. Please try again.',
  aborted: 'File reading was aborted. Please try again.',
}

const parseBackup = (text) => {
  try {
    return { json: JSON.parse(text) }
  } catch {
    return { error: ERRORS.invalidJson }
  }
}

const FileUpload = ({
  fileContent,
  setFileContent,
  fileName,
  setFileName,
  errorMessage,
  setErrorMessage,
}) => {
  const fileInputRef = useRef(null)
  const [isDragOver, setIsDragOver] = useState(false)

  const reject = (message) => {
    setFileContent(null)
    setErrorMessage(message)
  }

  const processFile = (file) => {
    if (file.size > AppInfo.MAX_UPLOAD_FILE_SIZE) {
      reject(ERRORS.tooLarge)
      return
    }
    setFileName(file.name)
    const reader = new FileReader()
    reader.onload = (event) => {
      const { json, error } = parseBackup(event.target.result)
      if (error) {
        reject(error)
        return
      }
      if (!isValidBackup(json)) {
        reject(ERRORS.invalidShape)
        return
      }
      setFileContent(json)
      setErrorMessage('')
    }
    reader.onerror = () => reject(ERRORS.readFailed)
    reader.onabort = () => reject(ERRORS.aborted)
    reader.readAsText(file)
  }

  const handleFileChange = (event) => {
    const file = event.target.files[0]
    event.target.value = ''
    if (file) processFile(file)
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragOver(false)
    const file = event.dataTransfer.files[0]
    if (file) processFile(file)
  }

  const handleDragOver = (event) => {
    event.preventDefault()
    setIsDragOver(true)
  }

  const openPicker = () => fileInputRef.current.click()

  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    openPicker()
  }

  const dropzoneClasses = [
    styles.dropzone,
    isDragOver && styles.active,
    fileContent && styles.uploaded,
    errorMessage && styles.failed,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={styles.upload}>
      <div
        role="button"
        tabIndex={0}
        className={dropzoneClasses}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragOver(false)}
        data-testid="backup-dropzone"
      >
        <span className={styles.iconTile}>
          <Icon
            name={fileContent ? 'check' : 'share'}
            size={22}
            color="var(--mo-accent)"
          />
        </span>
        {fileContent ? (
          <>
            <p className={styles.primary}>{fileName}</p>
            <p className={styles.secondary}>
              Ready to import · click to choose a different file
            </p>
          </>
        ) : (
          <>
            <p className={styles.primary}>Drag & drop or click to upload</p>
            <p className={styles.secondary}>JSON backup file</p>
          </>
        )}
      </div>
      <input
        type="file"
        ref={fileInputRef}
        className={styles.hidden}
        accept=".json,application/json"
        onChange={handleFileChange}
        data-testid="file-input"
      />
      <p
        className={styles.error}
        role="alert"
        data-testid="backup-error"
      >
        {errorMessage}
      </p>
    </div>
  )
}

export { ERRORS }
export default FileUpload
