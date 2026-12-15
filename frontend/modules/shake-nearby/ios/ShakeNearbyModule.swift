import ExpoModulesCore
import Network

// Finds other phones running Shake and sends them small messages.
//
// Two jobs, started separately:
//  - Advertising (NWListener): "I'm here." The TXT record carries displayName and userId,
//    so other phones know who we are without opening a connection.
//  - Browsing (NWBrowser): lists everyone advertising nearby. Only needed while the picker is open.
//
// includePeerToPeer lets this run over AWDL (AirDrop's phone-to-phone Wi-Fi),
// so it works without both phones being on the same Wi-Fi network.
//
// Distance (UWB) is optional: startRanging swaps Nearby Interaction tokens with
// nearby peers over the same link, and ShakeRanging reports onDistanceChanged.
public class ShakeNearbyModule: Module {
  private static let serviceType = "_shake._tcp"
  private static let permissionDenied: Int32 = -65570 // kDNSServiceErr_PolicyDenied
  private static let exchangeTimeout: TimeInterval = 10

  // All Network framework and ranging state lives on this queue.
  private let queue = DispatchQueue(label: "com.creativelabs.shake.nearby")
  private var listener: NWListener?
  private var browser: NWBrowser?
  private var myPeerId: String?
  private var endpoints: [String: NWEndpoint] = [:] // peerId -> where to connect
  private var connections: [ObjectIdentifier: NWConnection] = [:] // keeps connections alive

  private lazy var ranging = ShakeRanging(
    queue: queue,
    onDistance: { [weak self] peerId, meters in
      self?.sendEvent("onDistanceChanged", ["peerId": peerId, "meters": meters])
    },
    log: { [weak self] message in self?.log(message) }
  )

  public func definition() -> ModuleDefinition {
    Name("ShakeNearby")

    Events("onPeersChanged", "onMessage", "onLog", "onPermissionDenied", "onDistanceChanged")

    // True on iPhone 11 and later (UWB). False on iPads, older iPhones and the Simulator.
    Function("supportsDistance") { () -> Bool in
      ShakeRanging.isSupported
    }

    // Starts measuring distance to these peers (from onPeersChanged). Safe to call
    // again with the full list: peers already being measured are skipped.
    Function("startRanging") { (peerIds: [String]) in
      self.queue.async { peerIds.forEach { self.startRanging(peerId: $0) } }
    }

    // Stops the sessions this phone started. Sessions other phones started with us
    // end when they stop.
    Function("stopRanging") {
      self.queue.async { self.ranging.stopAll(role: .initiator) }
    }

    Function("hello") { () -> String in
      return "Hello from Swift 👋"
    }

    // Starts announcing this phone. Returns the peerId other phones will see us as.
    Function("startAdvertising") { (displayName: String, userId: String) -> String in
      let peerId = UUID().uuidString
      self.queue.async { self.advertise(peerId: peerId, displayName: displayName, userId: userId) }
      return peerId
    }

    Function("stopAdvertising") {
      self.queue.async { self.stopListener() }
    }

    Function("startBrowsing") {
      self.queue.async { self.browse() }
    }

    Function("stopBrowsing") {
      self.queue.async { self.stopBrowser() }
    }

    Function("stop") {
      self.queue.async { self.stopAll() }
    }

    // Opens a connection to the peer, sends the text, and closes it.
    AsyncFunction("send") { (peerId: String, text: String, promise: Promise) in
      self.queue.async { self.send(peerId: peerId, text: text, promise: promise) }
    }

    OnDestroy {
      self.queue.sync { self.stopAll() }
    }
  }

  // MARK: - Advertising

  private func advertise(peerId: String, displayName: String, userId: String) {
    stopListener()
    myPeerId = peerId

    let params = NWParameters.tcp
    params.includePeerToPeer = true

    let listener: NWListener
    do {
      listener = try NWListener(using: params)
    } catch {
      log("listener failed to create: \(error)")
      return
    }

    var txt = NWTXTRecord()
    txt["displayName"] = displayName
    txt["userId"] = userId
    listener.service = NWListener.Service(name: peerId, type: Self.serviceType, domain: nil, txtRecord: txt)

    listener.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready:
        self.log("advertising as \(displayName) (\(peerId.prefix(8)))")
      case .failed(let error):
        self.log("advertising failed: \(error)")
        self.checkPermission(error)
      case .waiting(let error):
        self.log("advertising waiting: \(error)")
        self.checkPermission(error)
      default:
        break
      }
    }
    listener.newConnectionHandler = { [weak self] connection in
      self?.receive(on: connection)
    }
    listener.start(queue: queue)
    self.listener = listener
  }

  private func stopListener() {
    listener?.cancel()
    listener = nil
  }

  // MARK: - Browsing

  private func browse() {
    stopBrowser()

    let params = NWParameters()
    params.includePeerToPeer = true
    let browser = NWBrowser(for: .bonjourWithTXTRecord(type: Self.serviceType, domain: nil), using: params)

    browser.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready:
        self.log("browsing")
      case .failed(let error):
        self.log("browsing failed: \(error)")
        self.checkPermission(error)
      case .waiting(let error):
        self.log("browsing waiting: \(error)")
        self.checkPermission(error)
      default:
        break
      }
    }
    browser.browseResultsChangedHandler = { [weak self] results, _ in
      self?.publishPeers(results)
    }
    browser.start(queue: queue)
    self.browser = browser
  }

  private func publishPeers(_ results: Set<NWBrowser.Result>) {
    var peers: [[String: String]] = []
    var nextEndpoints: [String: NWEndpoint] = [:]

    for result in results {
      guard case let .service(name, _, _, _) = result.endpoint, name != myPeerId else { continue }
      // Every Shake phone advertises a TXT record. Skip results without one: they're either
      // not ours or mid-removal (the TXT record disappears a moment before the service does).
      guard case let .bonjour(txt) = result.metadata,
            let userId = txt["userId"], !userId.isEmpty else { continue }
      let displayName = txt["displayName"] ?? "Someone"
      nextEndpoints[name] = result.endpoint
      peers.append(["peerId": name, "displayName": displayName, "userId": userId])
    }

    endpoints = nextEndpoints
    peers.sort { ($0["displayName"] ?? "") < ($1["displayName"] ?? "") }
    sendEvent("onPeersChanged", ["peers": peers])
  }

  private func stopBrowser() {
    browser?.cancel()
    browser = nil
    endpoints = [:]
    sendEvent("onPeersChanged", ["peers": [[String: String]]()])
  }

  // MARK: - Messaging

  private func send(peerId: String, text: String, promise: Promise) {
    guard let endpoint = endpoints[peerId] else {
      promise.reject("E_NO_PEER", "That person isn't nearby anymore")
      return
    }

    let params = NWParameters.tcp
    params.includePeerToPeer = true
    let connection = NWConnection(to: endpoint, using: params)
    let key = ObjectIdentifier(connection)
    connections[key] = connection

    var settled = false
    let finish: (Error?) -> Void = { [weak self] error in
      guard let self, !settled else { return }
      settled = true
      self.connections[key] = nil
      connection.cancel()
      if let error {
        promise.reject("E_SEND_FAILED", "\(error)")
      } else {
        promise.resolve(nil)
      }
    }

    connection.stateUpdateHandler = { [weak self] state in
      switch state {
      case .ready:
        // finalMessage closes our side, so the receiver knows the message is complete.
        connection.send(content: Data(text.utf8), contentContext: .finalMessage, isComplete: true,
                        completion: .contentProcessed { error in
          if error == nil { self?.log("sent to \(peerId.prefix(8))") }
          finish(error)
        })
      case .failed(let error), .waiting(let error):
        finish(error)
      default:
        break
      }
    }
    connection.start(queue: queue)

    // Don't leave the promise hanging if the peer never answers.
    queue.asyncAfter(deadline: .now() + 10) {
      finish(NSError(domain: "ShakeNearby", code: 1, userInfo: [NSLocalizedDescriptionKey: "Timed out"]))
    }
  }

  // Incoming connections carry either a plain message from send() (onMessage), or a
  // one-line JSON ranging request ({"type":"ni-hello"}) that we answer on the same connection.
  private func receive(on connection: NWConnection) {
    let key = ObjectIdentifier(connection)
    connections[key] = connection
    connection.start(queue: queue)
    readLine(connection) { [weak self] data in
      guard let self else { return }
      let close = {
        self.connections[key] = nil
        connection.cancel()
      }
      guard let data else {
        self.log("receive failed")
        return close()
      }
      if let message = Self.parse(data), message["type"] == "ni-hello" {
        return self.answerRangingRequest(message, on: connection, then: close)
      }
      if let text = String(data: data, encoding: .utf8) {
        self.log("received \(data.count) bytes")
        self.sendEvent("onMessage", ["text": text])
      }
      close()
    }
  }

  // MARK: - Ranging (UWB token swap)
  //
  //   us  -> them   {"type":"ni-hello", "from": ourPeerId, "token": ourToken}
  //   them -> us    {"type":"ni-reply", "token": theirToken}   or {"type":"ni-unsupported"}
  //
  // Both sides then run a Nearby Interaction session with the other's token.

  private func startRanging(peerId: String) {
    guard ShakeRanging.isSupported, let myPeerId, !ranging.has(.initiator, peerId),
          let endpoint = endpoints[peerId],
          let ourToken = ranging.prepare(.initiator, peerId) else { return }

    let hello = ["type": "ni-hello", "from": myPeerId, "token": ourToken]
    exchange(with: endpoint, line: hello) { [weak self] reply in
      guard let self else { return }
      if reply?["type"] == "ni-reply", let theirToken = reply?["token"],
         self.ranging.run(.initiator, peerId, peerToken: theirToken) {
        self.log("measuring distance to \(peerId.prefix(8))")
      } else {
        // No UWB on their side, an old app version, or they left: no distance for them.
        self.ranging.stop(.initiator, peerId)
      }
    }
  }

  private func answerRangingRequest(_ hello: [String: String], on connection: NWConnection, then close: @escaping () -> Void) {
    var reply = ["type": "ni-unsupported"]
    if ShakeRanging.isSupported, let from = hello["from"], let theirToken = hello["token"],
       let ourToken = ranging.prepare(.responder, from) {
      if ranging.run(.responder, from, peerToken: theirToken) {
        reply = ["type": "ni-reply", "token": ourToken]
      } else {
        ranging.stop(.responder, from)
      }
    }
    connection.send(content: Self.line(reply), contentContext: .finalMessage, isComplete: true,
                    completion: .contentProcessed { _ in close() })
  }

  // Sends one JSON line and waits for one JSON line back (nil on failure or timeout).
  private func exchange(with endpoint: NWEndpoint, line: [String: String], completion: @escaping ([String: String]?) -> Void) {
    let params = NWParameters.tcp
    params.includePeerToPeer = true
    let connection = NWConnection(to: endpoint, using: params)
    let key = ObjectIdentifier(connection)
    connections[key] = connection

    var settled = false
    let finish: ([String: String]?) -> Void = { [weak self] reply in
      guard !settled else { return }
      settled = true
      self?.connections[key] = nil
      connection.cancel()
      completion(reply)
    }

    connection.stateUpdateHandler = { [weak self] state in
      switch state {
      case .ready:
        connection.send(content: Self.line(line), completion: .contentProcessed { error in
          if error != nil { return finish(nil) }
          self?.readLine(connection) { data in finish(data.flatMap(Self.parse)) }
        })
      case .failed, .waiting:
        finish(nil)
      default:
        break
      }
    }
    connection.start(queue: queue)
    queue.asyncAfter(deadline: .now() + Self.exchangeTimeout) { finish(nil) }
  }

  // Reads until a newline or until the other side closes. nil if nothing arrived.
  private func readLine(_ connection: NWConnection, buffer: Data = Data(), completion: @escaping (Data?) -> Void) {
    connection.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { [weak self] data, _, isComplete, error in
      var buffer = buffer
      if let data { buffer.append(data) }
      if let newline = buffer.firstIndex(of: UInt8(ascii: "\n")) {
        return completion(buffer.prefix(upTo: newline))
      }
      if isComplete || error != nil {
        return completion(buffer.isEmpty ? nil : buffer)
      }
      self?.readLine(connection, buffer: buffer, completion: completion)
    }
  }

  private static func line(_ message: [String: String]) -> Data {
    var data = (try? JSONSerialization.data(withJSONObject: message)) ?? Data()
    data.append(UInt8(ascii: "\n"))
    return data
  }

  private static func parse(_ data: Data) -> [String: String]? {
    (try? JSONSerialization.jsonObject(with: data)) as? [String: String]
  }

  // MARK: - Helpers

  private func stopAll() {
    stopBrowser()
    stopListener()
    ranging.stopAll()
    connections.values.forEach { $0.cancel() }
    connections = [:]
  }

  private func checkPermission(_ error: NWError) {
    if case let .dns(code) = error, code == Self.permissionDenied {
      sendEvent("onPermissionDenied", [:])
    }
  }

  private func log(_ message: String) {
    sendEvent("onLog", ["message": message])
  }
}
