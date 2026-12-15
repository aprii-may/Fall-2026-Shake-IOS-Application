import { useEffect, useMemo, useState } from 'react';
import ShakeNearby from '../../modules/shake-nearby';

// Set to true to test distance sorting in the Simulator, which has no UWB:
// every nearby person gets a made-up distance that drifts every 1.5 seconds.
const FAKE_DISTANCES = false;

// While `active`, measures the distance (UWB, Nearby Interaction) to each nearby
// peer from onPeersChanged. Returns { supported, distances: { [peerId]: meters } }.
//
// Only iPhone 11 and later can measure; elsewhere `supported` is false and
// `distances` stays empty. Peers without UWB simply never get a distance.
export function usePeerDistances(peers, active) {
  const [distances, setDistances] = useState({});
  const supported = useMemo(() => FAKE_DISTANCES || ShakeNearby.supportsDistance(), []);
  const peerIds = peers.map((p) => p.peerId).join(',');

  // Listen for measurements, and stop ranging when the sheet closes.
  useEffect(() => {
    setDistances({});
    if (!active || !supported || FAKE_DISTANCES) return undefined;

    const sub = ShakeNearby.addListener('onDistanceChanged', ({ peerId, meters }) => {
      setDistances((prev) => {
        if (meters == null) {
          const { [peerId]: _gone, ...rest } = prev;
          return rest;
        }
        return { ...prev, [peerId]: meters };
      });
    });
    return () => {
      sub.remove();
      ShakeNearby.stopRanging();
    };
  }, [active, supported]);

  // Start measuring anyone new (the native side skips peers it's already measuring).
  useEffect(() => {
    if (!active || !supported || FAKE_DISTANCES || !peerIds) return;
    ShakeNearby.startRanging(peerIds.split(','));
  }, [active, supported, peerIds]);

  // Fake mode: drifting random distances.
  useEffect(() => {
    if (!active || !FAKE_DISTANCES || !peerIds) return undefined;
    const ids = peerIds.split(',');
    const tick = () =>
      setDistances((prev) =>
        Object.fromEntries(
          ids.map((id) => [id, Math.max(0.3, (prev[id] ?? 1 + Math.random() * 5) + (Math.random() - 0.5) * 1.5)])
        )
      );
    tick();
    const timer = setInterval(tick, 1500);
    return () => clearInterval(timer);
  }, [active, peerIds]);

  return { supported, distances };
}

// Closest first. Distances are compared in 0.5 m steps so people don't swap places
// every time a reading wobbles. People without a distance keep their order, last.
export function sortByDistance(peers, distances) {
  const bucket = (peer) => {
    const meters = distances[peer.peerId];
    return meters == null ? Infinity : Math.round(meters * 2) / 2;
  };
  return peers
    .map((peer, index) => ({ peer, index, bucket: bucket(peer) }))
    .sort((a, b) => a.bucket - b.bucket || a.index - b.index)
    .map(({ peer }) => peer);
}
