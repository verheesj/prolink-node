import { createClient } from '../dist/index.js';

const client = createClient({ deviceName: 'smoke-test', discoveryPort: 0 });

let gotReady = false;

client.on('ready', () => { gotReady = true; console.log('[smoke] ready'); });
client.on('error', (e) => console.log('[smoke] error', e?.message || e));
client.on('clock:tick', (t) => {
  // Just to ensure clock works after ready
});

client.start();

setTimeout(() => {
  client.stop();
  console.log('[smoke] stopped');
  if (!gotReady) {
    console.error('[smoke] did not reach ready state');
    process.exit(1);
  }
  process.exit(0);
}, 1500);


