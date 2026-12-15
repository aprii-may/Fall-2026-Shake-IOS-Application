import { useEffect, useState } from 'react';
import { Button, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import ShakeNearby from '../../modules/shake-nearby';
import { useAuth } from '../hooks/useAuth';

// Test bench for the shake-nearby module. Not the real UI.
export default function DebugScreen() {
  const { session } = useAuth();
  const [lines, setLines] = useState(['ready']);
  const [name, setName] = useState('Tester');
  const [peers, setPeers] = useState([]);
  const [advertising, setAdvertising] = useState(false);
  const [browsing, setBrowsing] = useState(false);

  const log = (msg) =>
    setLines((prev) => [...prev.slice(-200), `${new Date().toLocaleTimeString()}  ${msg}`]);

  useEffect(() => {
    const subs = [
      ShakeNearby.addListener('onPeersChanged', ({ peers }) => {
        setPeers(peers);
        log(`peers: ${peers.map((p) => p.displayName).join(', ') || '(none)'}`);
      }),
      ShakeNearby.addListener('onMessage', ({ text }) => log(`MESSAGE: ${text}`)),
      ShakeNearby.addListener('onLog', ({ message }) => log(`[swift] ${message}`)),
      ShakeNearby.addListener('onPermissionDenied', () =>
        log('Local Network permission denied. Turn it on in Settings > Shake.')
      ),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      ShakeNearby.stop();
    };
  }, []);

  const toggleAdvertising = () => {
    if (advertising) {
      ShakeNearby.stopAdvertising();
    } else {
      const userId = session?.user?.id ?? 'no-session';
      const myId = ShakeNearby.startAdvertising(name, userId);
      log(`my peerId ${myId.slice(0, 8)}, userId ${userId.slice(0, 8)}`);
    }
    setAdvertising(!advertising);
  };

  const toggleBrowsing = () => {
    if (browsing) ShakeNearby.stopBrowsing();
    else ShakeNearby.startBrowsing();
    setBrowsing(!browsing);
  };

  const sendTo = async (peer) => {
    try {
      await ShakeNearby.send(peer.peerId, JSON.stringify({ ticketId: 'test-123', from: name }));
      log(`sent to ${peer.displayName}`);
    } catch (e) {
      log(`send to ${peer.displayName} failed: ${e.message}`);
    }
  };

  return (
    <View style={{ flex: 1, paddingTop: 60, paddingHorizontal: 16 }}>
      <TextInput
        value={name}
        onChangeText={setName}
        editable={!advertising}
        placeholder="Display name"
        style={{ borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 8, fontSize: 16 }}
      />
      <Button title="Hello" onPress={() => log(ShakeNearby.hello())} />
      <Button title={advertising ? 'Stop advertising' : 'Start advertising'} onPress={toggleAdvertising} />
      <Button title={browsing ? 'Stop browsing' : 'Start browsing'} onPress={toggleBrowsing} />

      <Text style={{ fontWeight: '700', marginTop: 8 }}>Nearby ({peers.length}) - tap to send</Text>
      {peers.map((p) => (
        <Pressable
          key={p.peerId}
          onPress={() => sendTo(p)}
          style={{ padding: 10, marginTop: 4, backgroundColor: '#F0F0F0', borderRadius: 8 }}
        >
          <Text>{p.displayName}  <Text style={{ color: '#888' }}>{p.userId.slice(0, 8)}</Text></Text>
        </Pressable>
      ))}

      <ScrollView style={{ marginTop: 12 }}>
        {lines.map((line, i) => (
          <Text key={i} style={{ fontFamily: 'Menlo', fontSize: 11 }}>{line}</Text>
        ))}
      </ScrollView>
    </View>
  );
}
