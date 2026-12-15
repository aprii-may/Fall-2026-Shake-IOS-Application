import Foundation
import NearbyInteraction

// Measures the distance to nearby Shake users with UWB (Nearby Interaction).
//
// Two phones each need the other's discovery token before they can measure.
// ShakeNearbyModule swaps tokens over the AWDL link; this class owns the sessions.
//
// Either phone may start the swap, so a pair can end up with two sessions:
// one we started (.initiator) and one they started (.responder). Either one
// reports the distance, and neither phone has to wait for the other to "go first".
//
// Only iPhone 11 and later have UWB. On anything else (iPads, the Simulator)
// isSupported is false and nothing here runs.
final class ShakeRanging: NSObject, NISessionDelegate {
  enum Role: String {
    case initiator = "i"
    case responder = "r"
  }

  static var isSupported: Bool {
    NISession.deviceCapabilities.supportsPreciseDistanceMeasurement
  }

  private struct Entry {
    let session: NISession
    let peerId: String
    var peerToken: NIDiscoveryToken?
  }

  private let queue: DispatchQueue
  private let onDistance: (_ peerId: String, _ meters: Double?) -> Void
  private let log: (String) -> Void
  private var entries: [String: Entry] = [:] // "role:peerId" -> session
  private var keyBySession: [ObjectIdentifier: String] = [:]

  // All calls must happen on `queue`; session callbacks are delivered there too.
  init(queue: DispatchQueue, onDistance: @escaping (String, Double?) -> Void, log: @escaping (String) -> Void) {
    self.queue = queue
    self.onDistance = onDistance
    self.log = log
  }

  func has(_ role: Role, _ peerId: String) -> Bool {
    entries[key(role, peerId)] != nil
  }

  /// Creates a session for `peerId` and returns our token for it, encoded to send.
  func prepare(_ role: Role, _ peerId: String) -> String? {
    stop(role, peerId)
    let session = NISession()
    session.delegate = self
    session.delegateQueue = queue
    guard let token = session.discoveryToken, let encoded = Self.encode(token) else {
      session.invalidate()
      return nil
    }
    let k = key(role, peerId)
    entries[k] = Entry(session: session, peerId: peerId, peerToken: nil)
    keyBySession[ObjectIdentifier(session)] = k
    return encoded
  }

  /// Starts measuring once we have the peer's token. Returns false if the token is bad.
  @discardableResult
  func run(_ role: Role, _ peerId: String, peerToken encoded: String) -> Bool {
    let k = key(role, peerId)
    guard var entry = entries[k], let token = Self.decode(encoded) else { return false }
    entry.peerToken = token
    entries[k] = entry
    entry.session.run(NINearbyPeerConfiguration(peerToken: token))
    return true
  }

  func stop(_ role: Role, _ peerId: String) {
    remove(key(role, peerId))
  }

  /// Stops every session, or only those with `role`.
  func stopAll(role: Role? = nil) {
    for k in entries.keys where role == nil || k.hasPrefix("\(role!.rawValue):") {
      remove(k)
    }
  }

  // MARK: - NISessionDelegate (called on `queue`)

  func session(_ session: NISession, didUpdate nearbyObjects: [NINearbyObject]) {
    guard let entry = entry(for: session), let meters = nearbyObjects.first?.distance else { return }
    onDistance(entry.peerId, Double(meters))
  }

  func session(_ session: NISession, didRemove nearbyObjects: [NINearbyObject], reason: NINearbyObject.RemovalReason) {
    guard let k = keyBySession[ObjectIdentifier(session)], let entry = entries[k] else { return }
    switch reason {
    case .timeout:
      // Lost line of sight or moved apart. Keep trying with the same token.
      if let token = entry.peerToken { session.run(NINearbyPeerConfiguration(peerToken: token)) }
    case .peerEnded:
      remove(k)
    @unknown default:
      break
    }
  }

  func sessionWasSuspended(_ session: NISession) {}

  func sessionSuspensionEnded(_ session: NISession) {
    if let token = entry(for: session)?.peerToken {
      session.run(NINearbyPeerConfiguration(peerToken: token))
    }
  }

  func session(_ session: NISession, didInvalidateWith error: Error) {
    guard let k = keyBySession[ObjectIdentifier(session)] else { return }
    if let niError = error as? NIError, niError.code == .userDidNotAllow {
      log("ranging not allowed: turn on Nearby Interactions for Shake in Settings")
    } else {
      log("ranging stopped: \(error.localizedDescription)")
    }
    remove(k)
  }

  // MARK: - Helpers

  private func key(_ role: Role, _ peerId: String) -> String { "\(role.rawValue):\(peerId)" }

  private func entry(for session: NISession) -> Entry? {
    keyBySession[ObjectIdentifier(session)].flatMap { entries[$0] }
  }

  private func remove(_ k: String) {
    guard let entry = entries.removeValue(forKey: k) else { return }
    keyBySession[ObjectIdentifier(entry.session)] = nil
    entry.session.invalidate()
    // Only report "no distance" when no other session is still measuring this peer.
    if !entries.values.contains(where: { $0.peerId == entry.peerId }) {
      onDistance(entry.peerId, nil)
    }
  }

  static func encode(_ token: NIDiscoveryToken) -> String? {
    (try? NSKeyedArchiver.archivedData(withRootObject: token, requiringSecureCoding: true))?.base64EncodedString()
  }

  static func decode(_ string: String) -> NIDiscoveryToken? {
    guard let data = Data(base64Encoded: string) else { return nil }
    return try? NSKeyedUnarchiver.unarchivedObject(ofClass: NIDiscoveryToken.self, from: data)
  }
}
