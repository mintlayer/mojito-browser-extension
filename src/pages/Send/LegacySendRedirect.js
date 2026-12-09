import { Navigate, useParams } from 'react-router'

const LegacySendRedirect = () => {
  const { coinType } = useParams()
  return (
    <Navigate
      to="/send"
      replace
      state={{ asset: coinType }}
    />
  )
}

export default LegacySendRedirect
