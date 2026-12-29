'use strict';

// SMF type 0/1. Never decode text, run SysEx, or allocate by a file-supplied
// length. Ticks for tracks in the same file share one tempo map.
function parseBellMidi(buffer) {
  const fail = message => { throw new Error(message); };
  let view;
  try {
    view = ArrayBuffer.isView(buffer)
      ? new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      : new DataView(buffer);
  } catch {
    fail('MIDI データを読み込めません。');
  }
  const size = view.byteLength;
  if (size > 4 * 1024 * 1024) fail('4 MiB 以下の MIDI ファイルを選んでください。');

  let pos = 0, limit = size;
  function take(n) {
    if (n > limit - pos) fail('MIDI データが途中で切れています。');
    const start = pos;
    pos += n;
    return start;
  }
  const byte = () => view.getUint8(take(1));
  const word = () => view.getUint16(take(2));
  const long = () => view.getUint32(take(4));
  function dataByte() {
    const n = byte();
    if (n > 127) fail('MIDI のデータバイトが不正です。');
    return n;
  }
  function variable() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = byte();
      value = value * 128 + (b & 127);
      if (b < 128) return value;
    }
    fail('MIDI の可変長数値が長すぎます。');
  }

  if (size < 14 || long() !== 0x4d546864) fail('標準 MIDI ファイル（.mid）を選んでください。');
  const headerSize = long();
  if (headerSize < 6) fail('MIDI のヘッダーが不正です。');
  const format = word(), tracks = word(), division = word();
  take(headerSize - 6);
  if (format > 1) fail('MIDI 形式 0 または 1 に対応しています。');
  if (tracks < 1 || tracks > 256 || (format === 0 && tracks !== 1)) {
    fail('トラック数が不正です。形式 0 は 1 本、形式 1 は 1～256 本です。');
  }

  // SMPTE -29 denotes drop-frame timing at 30000/1001 frames/s.
  const smpte = !!(division & 0x8000);
  let step;
  if (smpte) {
    const fps = 256 - (division >> 8), ticks = division & 255;
    if (![24,25,29,30].includes(fps) || !ticks) fail('SMPTE の時間指定が不正です。');
    step = 1 / ((fps === 29 ? 30000 / 1001 : fps) * ticks);
  } else {
    if (!division) fail('MIDI の時間分解能が 0 です。');
    step = 0.5 / division; // 120 BPM until the first tempo event.
  }

  const timeline = [];
  let count = 0, kept = 0, endTick = 0;
  function readTrack() {
    let tick = 0, status = 0;
    while (pos < limit) {
      if (++count > 200000) fail('MIDI イベントが多すぎます。20 万件まで対応しています。');
      tick += variable();
      const first = byte();
      if (first === 0xff) {
        status = 0;
        const type = dataByte(), length = variable(), begin = take(length);
        if (type === 0x2f) {
          if (length || pos !== limit) fail('MIDI トラックの終了位置が不正です。');
          endTick = Math.max(endTick, tick);
          return;
        }
        if (type === 0x51) {
          if (length !== 3) fail('テンポのデータ長が不正です。');
          const tempo = view.getUint16(begin) * 256 + view.getUint8(begin + 2);
          if (!tempo) fail('テンポの指定が不正です。');
          if (!smpte) timeline.push({tick, tempo});
        }
        continue;
      }
      if (first === 0xf0 || first === 0xf7) {
        status = 0;
        take(variable());
        continue;
      }
      if (first >= 0xf0) fail('標準 MIDI にないイベントです。');
      if (first >= 0x80) status = first;
      if (!status) fail('MIDI のステータスがありません。');
      const kind = status >> 4;
      const a = first < 0x80 ? first : dataByte();
      if (kind === 12 || kind === 13) continue; // program / channel pressure
      const b = dataByte();
      if (kind === 8 || kind === 9 || (kind === 11 && (a === 64 || a === 120 || a === 123))) {
        if (++kept > 100000) fail('再生対象のイベントが 10 万件を超えています。');
        // Preserve channel, release velocity and the Note On velocity-0 convention.
        timeline.push({tick, data:[status,a,b]});
      }
    }
    fail('MIDI トラックの終了イベントがありません。');
  }

  let found = 0, chunks = 0;
  while (pos < size) {
    if (++chunks > 1024) fail('MIDI ファイルのデータ区画が多すぎます。');
    const id = long(), length = long();
    if (id === 0x4d546864) fail('MIDI のヘッダーが重複しています。');
    if (id !== 0x4d54726b) { take(length); continue; }
    if (++found > tracks) fail('ヘッダーよりもトラック数が多くなっています。');
    if (length > size - pos) fail('MIDI トラックが途中で切れています。');
    limit = pos + length;
    readTrack();
    limit = size;
  }
  if (found !== tracks) fail('MIDI トラックが不足しています。');

  // Stable sort preserves original ordering of simultaneous releases, pedal
  // messages and attacks. Integrate only at tempo changes to minimize drift.
  timeline.sort((a,b) => a.tick - b.tick);
  const events = [];
  let originTick = 0, originTime = 0;
  const seconds = tick => originTime + (tick - originTick) * step;
  for (const item of timeline) {
    const time = seconds(item.tick);
    if (item.tempo) {
      originTime = time;
      originTick = item.tick;
      step = item.tempo / (1000000 * division);
    } else {
      events.push({time, data:item.data});
    }
  }
  const duration = seconds(endTick);
  if (duration > 7200) fail('2 時間以内の MIDI ファイルを選んでください。');
  return {events, duration};
}

if (typeof module !== 'undefined') module.exports = {parseBellMidi};
