import { requireNativeModule } from 'expo';

// Native side: modules/shake-nearby/ios/ShakeNearbyModule.swift (+ ShakeRanging.swift for UWB)
//
// Functions:
//   hello() -> string
//   startAdvertising(displayName, userId) -> myPeerId   (call while the app is in the foreground)
//   stopAdvertising()
//   startBrowsing() / stopBrowsing()                    (only while the picker is open)
//   stop()                                              (stops everything)
//   send(peerId, text) -> Promise<void>
//   supportsDistance() -> boolean                       (UWB: iPhone 11 and later only)
//   startRanging(peerIds) / stopRanging()               (measure distance to these peers)
//
// Events (ShakeNearby.addListener(name, fn) returns { remove() }):
//   onPeersChanged    { peers: [{ peerId, displayName, userId }] }
//   onDistanceChanged { peerId, meters }   meters is null when the distance is lost
//   onMessage         { text }
//   onLog             { message }
//   onPermissionDenied {}   Local Network access was turned off in Settings
const ShakeNearby = requireNativeModule('ShakeNearby');

export default ShakeNearby;
