import dgram from 'node:dgram';
import os from 'node:os';
import EventEmitter from 'node:events';
import { parsePacket } from './protocol.js';
import { MusicalClock } from './clock.js';
import { TriggerEngine } from './triggers.js';
const PROLINK_PORT = 50000; // Discovery / heartbeat
const DEFAULT_BROADCAST_ADDR = '255.255.255.255';
function getBroadcastInterfaces() {
  const interfaces = os.networkInterfaces();
  const addrs = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        addrs.push({
          address: entry.address,
          broadcast: DEFAULT_BROADCAST_ADDR
        });
      }
    }
  }
  return addrs;
}
export class ProLinkClient extends EventEmitter {
  constructor(options = {}) {
    super();
    this.deviceName = options.deviceName || 'prolink-node';
    this.heartbeatIntervalMs = options.heartbeatIntervalMs || 2000;
    this.discoveryPort = options.discoveryPort || PROLINK_PORT;
    this.deviceTtlMs = options.deviceTtlMs || 7000;
    this.filter = options.filter || null; // { hosts?: Set<string>, names?: RegExp }
    this.socket = null;
    this.heartbeatTimer = null;
    this.sweepTimer = null;
    this.running = false;
    this.devices = new Map(); // key: host, value: { host, name?, lastSeenMs }

    this.clock = new MusicalClock();
    this.clock.setListener(tick => {
      if (this.#passesFilter('*')) this.emit('clock:tick', tick);
    });
    this.triggers = new TriggerEngine();
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.socket = dgram.createSocket('udp4');
    this.socket.on('error', err => {
      this.emit('error', err);
    });
    this.socket.on('message', (msg, rinfo) => {
      try {
        this.#handleMessage(msg, rinfo);
      } catch (err) {
        this.emit('error', err);
      }
    });
    this.socket.bind(this.discoveryPort, () => {
      try {
        this.socket.setBroadcast(true);
      } catch {}
      this.emit('ready');
      this.#startHeartbeat();
      this.#startSweeper();
      this.clock.start();
    });
  }
  stop() {
    this.running = false;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {}
      this.socket = null;
    }
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.clock.stop();
    this.emit('stopped');
  }
  #startHeartbeat() {
    const interfaces = getBroadcastInterfaces();
    const sendBeat = () => {
      if (!this.socket || !this.running) return;
      const payload = this.#buildDiscoveryPacket();
      for (const _iface of interfaces) {
        this.socket.send(payload, 0, payload.length, this.discoveryPort, DEFAULT_BROADCAST_ADDR);
      }
    };
    sendBeat();
    this.heartbeatTimer = setInterval(sendBeat, this.heartbeatIntervalMs);
  }
  #buildDiscoveryPacket() {
    // Minimal discovery-style packet to announce presence on Pro DJ Link network.
    // This is NOT the full Pioneer spec; it is sufficient for announcing and listening.
    const name = Buffer.from(this.deviceName, 'utf8');
    const buf = Buffer.alloc(12 + name.length);
    // Header magic (placeholder, non-conflicting)
    buf.writeUInt32BE(0x504C4E4B, 0); // 'PLNK'
    // Version / flags (placeholder)
    buf.writeUInt16BE(0x0001, 4);
    // Name length
    buf.writeUInt16BE(name.length, 6);
    // Reserved
    buf.writeUInt32BE(0, 8);
    name.copy(buf, 12);
    return buf;
  }
  #handleMessage(msg, rinfo) {
    // Very minimal demux: try to detect our placeholder header first
    if (msg.length >= 8) {
      const magic = msg.readUInt32BE(0);
      if (magic === 0x504C4E4B) {
        const nameLen = msg.readUInt16BE(6);
        const name = msg.slice(12, 12 + nameLen).toString('utf8');
        if (this.#passesFilter(rinfo.address, name)) {
          this.#notePresence(rinfo.address, name);
          this.emit('device', {
            host: rinfo.address,
            port: rinfo.port,
            name
          });
        }
        return;
      }
    }

    // Parse for plausible tempo, beat, and track info, then emit raw packet too.
    const parsed = parsePacket(msg);
    if (parsed.tempo) {
      if (this.#passesFilter(rinfo.address)) this.emit('tempo', {
        host: rinfo.address,
        port: rinfo.port,
        bpm: parsed.tempo.bpm,
        confidence: parsed.tempo.confidence
      });
      this.clock.updateTempo(parsed.tempo.bpm);
    }
    if (parsed.beat) {
      if (this.#passesFilter(rinfo.address)) this.emit('beat', {
        host: rinfo.address,
        port: rinfo.port,
        phase: parsed.beat.phase,
        confidence: parsed.beat.confidence
      });
      // Map phase (0..3 quarters) to fraction 0..1 if our heuristic detected 0..3
      const phaseFraction = parsed.beat.phase / 4;
      this.clock.updatePhase(phaseFraction);
      this.#dispatchTrigger({
        type: 'beat',
        host: rinfo.address,
        port: rinfo.port,
        phase: parsed.beat.phase
      });
    }
    if (parsed.track) {
      if (this.#passesFilter(rinfo.address)) this.emit('track', {
        host: rinfo.address,
        port: rinfo.port,
        title: parsed.track.title,
        confidence: parsed.track.confidence
      });
      this.#dispatchTrigger({
        type: 'track',
        host: rinfo.address,
        port: rinfo.port,
        title: parsed.track.title
      });
    }
    if (this.#passesFilter(rinfo.address)) this.emit('packet', {
      host: rinfo.address,
      port: rinfo.port,
      data: msg
    });
  }
  #notePresence(host, name) {
    const now = Date.now();
    const existing = this.devices.get(host);
    if (!existing) {
      this.devices.set(host, {
        host,
        name,
        lastSeenMs: now
      });
      this.emit('device:joined', {
        host,
        name
      });
    } else {
      if (name && name !== existing.name) {
        existing.name = name;
        this.emit('device:updated', {
          host,
          name
        });
      }
      existing.lastSeenMs = now;
    }
  }
  #startSweeper() {
    const sweep = () => {
      const now = Date.now();
      for (const [host, info] of this.devices.entries()) {
        if (now - info.lastSeenMs > this.deviceTtlMs) {
          this.devices.delete(host);
          if (this.#passesFilter(host, info.name)) {
            this.emit('device:left', {
              host,
              name: info.name
            });
          }
        }
      }
    };
    this.sweepTimer = setInterval(sweep, Math.max(1000, Math.floor(this.deviceTtlMs / 2)));
  }
  #passesFilter(host, name) {
    if (!this.filter) return true;
    const {
      hosts,
      names
    } = this.filter;
    if (host !== '*' && hosts && hosts.size && !hosts.has(host)) return false;
    if (names && name && names instanceof RegExp && !names.test(name)) return false;
    return true;
  }

  // Triggers API
  addTrigger(rule) {
    return this.triggers.addTrigger(rule);
  }
  clearTriggers() {
    this.triggers.clear();
  }
  #dispatchTrigger(evt) {
    this.triggers.handle(evt);
  }
}
export function createClient(options) {
  return new ProLinkClient(options);
}
export default {
  ProLinkClient,
  createClient
};