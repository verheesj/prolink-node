// Heuristic scanning for plausible Pro DJ Link data in raw UDP packets.
// This is intentionally conservative and best-effort without relying on
// proprietary formats. It emits data only when it looks reasonable.

function scanForTempoBpm(buffer) {
  // Look for a 16-bit big-endian value that could be BPM*100 in [60.00..220.00]
  for (let i = 0; i + 1 < buffer.length; i += 1) {
    const v = buffer.readUInt16BE(i);
    if (v >= 6000 && v <= 22000) {
      const bpm = v / 100;
      return {
        bpm,
        confidence: 0.5,
        offset: i
      };
    }
  }
  return null;
}
function scanForBeatPhase(buffer) {
  // Try to find a byte that cycles 0..3 (common for beat in quarters)
  // We cannot know history inside this buffer alone, so just expose any 0..3 value
  for (let i = 0; i < buffer.length; i += 1) {
    const v = buffer[i];
    if (v >= 0 && v <= 3) {
      return {
        phase: v,
        confidence: 0.3,
        offset: i
      };
    }
  }
  return null;
}
function scanForTrackName(buffer) {
  // Attempt to extract a UTF-8-ish printable sequence that looks like a filename or title
  // We decode as latin1 to avoid exceptions; then filter to printable chars.
  const s = buffer.toString('latin1');
  const candidates = s.split('\u0000');
  for (const c of candidates) {
    const t = c.replace(/[^\x20-\x7E]/g, '').trim();
    if (!t) continue;
    // Heuristics: contains typical filename/title hints
    if (/(\.mp3|\.wav|\.aiff|track|title|artist|\/|\\)/i.test(t) && t.length >= 5 && t.length <= 128) {
      return {
        title: t,
        confidence: 0.3
      };
    }
  }
  return null;
}
export function parsePacket(buffer) {
  const result = {};
  const tempo = scanForTempoBpm(buffer);
  if (tempo) result.tempo = tempo;
  const beat = scanForBeatPhase(buffer);
  if (beat) result.beat = beat;
  const track = scanForTrackName(buffer);
  if (track) result.track = track;
  return result;
}