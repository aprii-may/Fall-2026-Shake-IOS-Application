import { requireNativeView, requireOptionalNativeModule } from 'expo';

// Native side: modules/add-pass-button/ios/AddPassButtonModule.swift
// Apple's PKAddPassButton ("Add to Apple Wallet"). iOS only.
//   onAddPass   called when it is tapped
// null on Android, or in an app build made before this module existed.
const NativeAddPassButton = requireOptionalNativeModule('AddPassButton') ? requireNativeView('AddPassButton') : null;

export default NativeAddPassButton;
