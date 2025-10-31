## prolink-node

Node.js client for Pioneer Pro DJ Link style discovery and packet capture. Emits device presence and raw packets so you can build triggers similar to beat-link-trigger.

This is a clean Node.js implementation inspired by Deep Symmetry's excellent beat-link-trigger project. For concepts and capabilities, see the upstream project: [beat-link-trigger](https://github.com/Deep-Symmetry/beat-link-trigger).

### Install

```bash
npm install prolink-node
```

### Usage

```js
import { createClient } from 'prolink-node';

const client = createClient({ deviceName: 'my-node-listener' });

client.on('ready', () => console.log('ProLink ready'));
client.on('device', (d) => console.log('Device seen:', d));
client.on('packet', (p) => console.log('Raw packet:', p.host, p.data.length));
client.on('error', (e) => console.error('Error:', e));

client.start();

process.on('SIGINT', () => {
  client.stop();
  process.exit(0);
});
```

#### Clock and triggers

```js
import { createClient } from 'prolink-node';

const client = createClient();

client.on('clock:tick', (t) => {
  // Called frequently with next beat ETA
  // t = { bpm, beatMs, phase, nextInMs, quantization }
});

// Fire an action every 4th beat
const remove = client.addTrigger({
  name: 'every4th',
  when: (() => { let i = 0; return (evt) => evt.type === 'beat' && (++i % 4) === 0; })(),
  do: (evt) => console.log('Fourth beat!', evt)
});

// later: remove();
```

#### Presence tracking and filters

```js
import { createClient } from 'prolink-node';

const client = createClient({
  deviceName: 'show-controller',
  deviceTtlMs: 8000,
  filter: {
    hosts: new Set(['192.168.1.101', '192.168.1.102']),
    names: /CDJ|XDJ/i
  }
});

client.on('device:joined', (e) => console.log('Joined:', e));
client.on('device:left', (e) => console.log('Left:', e));

client.start();
```

### API

- `createClient(options)` → `ProLinkClient`
  - **options.deviceName**: string (default: `prolink-node`)
  - **options.heartbeatIntervalMs**: number (default: 2000)
  - **options.discoveryPort**: number (default: 50000)

Events:
- **ready**: socket bound and heartbeat started
- **device**: `{ host, port, name }` when another client announces
- **device:joined**: `{ host, name }` first seen within TTL window
- **device:updated**: `{ host, name }` name changed
- **device:left**: `{ host, name }` not seen for `deviceTtlMs`
- **packet**: `{ host, port, data }` raw UDP packet for advanced parsing
- **tempo**: `{ host, port, bpm, confidence }` when plausible tempo found
- **beat**: `{ host, port, phase, confidence }` when plausible beat phase found
- **track**: `{ host, port, title, confidence }` when plausible title/filename found
- **clock:tick**: `{ bpm, beatMs, phase, nextInMs, quantization }` periodic clock tick with next beat ETA
- **error**: error object
- **stopped**: after `stop()`

Methods:
- `start()`
- `stop()`
- `addTrigger(rule)` / `clearTriggers()`

### Notes

- This library focuses on Node.js-first ergonomics. It does not bundle Java or Clojure code.
- Packet parsing for beats/tempo/track is intentionally exposed via the `packet` event for incremental development. Contributions welcome to add decoders.
- Device presence is TTL-based and heuristic; actual Pioneer discovery frames may differ.

### Credits

- Inspired by Deep-Symmetry's work: `beat-link-trigger` ([GitHub](https://github.com/Deep-Symmetry/beat-link-trigger)).

### License

MIT


