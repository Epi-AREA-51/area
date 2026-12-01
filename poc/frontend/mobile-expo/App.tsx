import { useState } from 'react';
import { Button, SafeAreaView, Text, TextInput } from 'react-native';

export default function App() {
  const [server, setServer] = useState('http://192.168.1.10:8080');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');

  const signIn = () =>
    fetch(`${server}/ping`)
      .then((r) => r.text())
      .then((body) => setStatus(`Signed in as ${email}, server said ${body}`))
      .catch((e) => setStatus(`Cannot reach ${server}: ${e.message}`));

  return (
    <SafeAreaView style={{ padding: 24, gap: 12 }}>
      <Text accessibilityRole="header">AREA</Text>
      <TextInput accessibilityLabel="Server address" value={server} onChangeText={setServer} />
      <TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} />
      <TextInput accessibilityLabel="Password" secureTextEntry />
      <Button title="Sign in" onPress={signIn} />
      <Text>{status}</Text>
    </SafeAreaView>
  );
}
