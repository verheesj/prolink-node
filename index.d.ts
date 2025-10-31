import { EventEmitter } from 'events';

export interface ProLinkFilterOptions {
  hosts?: Set<string>;
  names?: RegExp;
}

export interface ProLinkClientOptions {
  deviceName?: string;
  heartbeatIntervalMs?: number;
  discoveryPort?: number;
  deviceTtlMs?: number;
  filter?: ProLinkFilterOptions | null;
}

export interface DeviceEvent {
  host: string;
  port?: number;
  name?: string;
}

export interface TempoEvent {
  host: string;
  port: number;
  bpm: number;
  confidence?: number;
}

export interface BeatEvent {
  host: string;
  port: number;
  phase: number;
  confidence?: number;
}

export interface TrackEvent {
  host: string;
  port: number;
  title: string;
  confidence?: number;
}

export class ProLinkClient extends EventEmitter {
  constructor(options?: ProLinkClientOptions);
  start(): void;
  stop(): void;

  // Triggers
  addTrigger(rule: { name?: string; when: (evt: any) => boolean; do: (evt: any) => void; once?: boolean }): () => void;
  clearTriggers(): void;

  on(event: 'ready', listener: () => void): this;
  on(event: 'stopped', listener: () => void): this;
  on(event: 'error', listener: (err: unknown) => void): this;
  on(event: 'device', listener: (e: DeviceEvent) => void): this;
  on(event: 'device:joined', listener: (e: DeviceEvent) => void): this;
  on(event: 'device:updated', listener: (e: DeviceEvent) => void): this;
  on(event: 'device:left', listener: (e: DeviceEvent) => void): this;
  on(event: 'tempo', listener: (e: TempoEvent) => void): this;
  on(event: 'beat', listener: (e: BeatEvent) => void): this;
  on(event: 'track', listener: (e: TrackEvent) => void): this;
  on(event: 'clock:tick', listener: (e: { bpm: number; beatMs: number; phase: number; nextInMs: number; quantization: 'beat' | 'bar'; }) => void): this;
}

export function createClient(options?: ProLinkClientOptions): ProLinkClient;

declare const _default: {
  ProLinkClient: typeof ProLinkClient;
  createClient: typeof createClient;
};
export default _default;


