import CreateAccount from './CreateAccount/CreateAccount.tsx'
import RestoreAccountMnemonic from './RestoreAccount/RestoreAccountMnemonic/RestoreAccountMnemonic'
import RestoreAccountJson from './RestoreAccount/RestoreAccountJson/RestoreAccountJson'

import LoginContainer from './Login/Login.tsx'
import SetPassword from './Login/SetPassword.tsx'

import ShowAddress from './Wallet/ShowAddress'

import NftList from './Wallet/Nft/NftList'

import DeleteAccount from './DeleteAccount/DeleteAccount'
import SettingsDelete from './Settings/SettingsDelete/SettingsDelete'
import SettingsTestnet from './Settings/SettingsTestnet/SettingsTestnet.tsx'
import SettingsAbout from './Settings/SettingsAbout/SettingsAbout.tsx'
import SettingsBackup from './Settings/SettingsBackup/SettingsBackup'
import SettingsSection from './Settings/SettingsSection/SettingsSection.tsx'
import SettingsConnections from './Settings/SettingsConnections/SettingsConnections.tsx'
import SettingsPasskey from './Settings/SettingsPasskey/SettingsPasskey'
import SettingsAppearance from './Settings/SettingsAppearance/SettingsAppearance.tsx'
import SettingsLock from './Settings/SettingsLock/SettingsLock.tsx'
import SettingsHideBalances from './Settings/SettingsHideBalances/SettingsHideBalances.tsx'

import TransactionView from './TransactionView/TransactionView'

import SignMessage from './Message/SignMessage/SignMessage'
import VerifyMessage from './Message/VerifyMessage/VerifyMessage'

import ExternalTransactionPreview from './SignTransaction/ExternalTransactionPreview/ExternalTransactionPreview'
import InternalTransactionPreview from './SignTransaction/InternalTransactionPreview/InternalTransactionPreview'
import JsonPreview from './SignTransaction/JsonPreview/JsonPreview'
import TransactionSummary from './SignTransaction/TransactionSummary/TransactionSummary'

/* istanbul ignore next */
const Wallet = {
  ShowAddress,
  NftList,
}

/* istanbul ignore next */
const Login = {
  Login: LoginContainer,
  SetPassword,
}

const Settings = {
  SettingsAbout,
  SettingsTestnet,
  SettingsDelete,
  SettingsBackup,
  SettingsSection,
  SettingsConnections,
  SettingsPasskey,
  SettingsAppearance,
  SettingsLock,
  SettingsHideBalances,
}

const RestoreAccount = {
  RestoreAccountMnemonic,
  RestoreAccountJson,
}

const Message = {
  SignMessage,
  VerifyMessage,
}

const SignTransaction = {
  ExternalTransactionPreview,
  InternalTransactionPreview,
  JsonPreview,
  TransactionSummary,
}

export {
  CreateAccount,
  RestoreAccount,
  DeleteAccount,
  Wallet,
  Login,
  Settings,
  Message,
  SignTransaction,
  TransactionView,
}
