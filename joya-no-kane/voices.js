'use strict';

// MIDI shares the active Foundry's context, timbre, compressor and volume.
// Keep its groups and route separate from the valley delays and the room IR:
// panic can disconnect every note immediately, including its released tail.
window.BellVoices = class BellVoices {
  constructor(audio, cfg) {
    this.audio = audio;
    this.cfg = cfg;
    this.held = new Map();
    this.groups = new Set();
    this.releaseSeconds = 1.4;

    // Inherit the lazily enabled context and noise buffer. Foundry.strike()
    // pushes a group into this private queue. It never enters audio.voices.
    this.source = Object.create(audio);
    this.source.bus = null;
    this.source.voices = [];
    this.source.spatial = () => {};
  }

  get limit() { return 8; }
  get active() { return [...this.held.keys()]; }
  get releaseSeconds() { return this.release; }
  set releaseSeconds(s) {
    this.release = Number.isFinite(+s) ? Math.min(5, Math.max(.1, +s)) : 1.4;
  }

  on(id, note, velocity) {
    if (velocity === 0) return this.off(id);
    const {ctx, limiter} = this.audio;
    if (!ctx || !limiter || ctx.state === 'closed' ||
        !Number.isInteger(note) || note < 0 || note > 127 ||
        !Number.isFinite(velocity) || velocity < 1 || velocity > 127) return false;

    // Solve the original contact at the source bell's pitch, then transpose
    // the modes. Re-exciting at e.g. 12 kHz would suppress the fundamental.
    const p = {mass:75, root:74, beat:.8, tail:110, chord:'minor', ...this.cfg};
    const hit = referenceImpact(p, .12 + 1.95 * (velocity / 127) ** 1.15);
    const tone = radiation(hit, p);
    const hz = 440 * 2 ** ((note - 69) / 12);
    const pitched = modes(hz, tone.tune.beat, p.chord, tone.hard, tone.tune.tail);
    // Match the split mode pairs without scaling the beat rate. Retain the
    // strongest 18 partials per key; Foundry omits any above the audio band.
    tone.list.forEach((part, i) => { part[0] = pitched[i][0]; });
    const fundamental = tone.list.shift();
    tone.list = [fundamental, ...tone.list.sort((a, b) => b[1] - a[1]).slice(0, 17)];
    tone.tune.root = hz;
    tone.wood *= .52;
    if (this.held.has(id)) this.steal(this.held.get(id));
    if (this.groups.size >= this.limit) {
      const oldest = [...this.groups];
      this.steal(oldest.find(v => v.released) || oldest[0]);
    }

    if (!this.source.bus) {
      this.source.bus = ctx.createGain();
      this.source.bus.connect(limiter);
    }
    this.source.strike(hit, {...p, toneMode:'frequency', root:hz}, tone);
    const group = this.source.voices.pop();
    if (!group) return false;
    group.out.gain.value = .68;
    group.id = id;
    this.groups.add(group);
    this.held.set(id, group);
    group.oscs[0]?.addEventListener('ended', () => {
      const stillHeld = this.held.get(group.id) === group;
      this.forget(group);
      if (stillHeld) this.onEnd?.();
    }, {once:true});
    return true;
  }

  off(id) {
    const group = this.held.get(id);
    if (!group) return false;
    this.held.delete(id);
    group.released = true;
    // Give even a very short key tap an audible attack.
    const t = Math.max(this.audio.ctx.currentTime, group.t + .04);
    const end = t + this.release;
    const gain = group.out.gain;
    gain.setValueAtTime(gain.value, t);
    gain.exponentialRampToValueAtTime(.00068, end);
    gain.linearRampToValueAtTime(0, end + .004);
    for (const osc of group.oscs) osc.stop(end + .005);
    return true;
  }

  forget(group) {
    if (this.held.get(group.id) === group) this.held.delete(group.id);
    this.groups.delete(group);
    group.out.disconnect();
  }

  steal(group) {
    const now = this.audio.ctx.currentTime;
    const gain = group.out.gain;
    // Retire a sounding voice in 10 ms. A note stolen before its scheduled
    // onset can be removed immediately, even in a large same-tick chord.
    if (now <= group.t) this.forget(group);
    else {
      const level = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(level, now);
      gain.linearRampToValueAtTime(0, now + .01);
      this.groups.delete(group);
      if (this.held.get(group.id) === group) this.held.delete(group.id);
    }
    for (const osc of group.oscs) osc.stop(now + .011);
  }

  panic() {
    // Also silence any voice still finishing its 10 ms theft fade.
    this.source.bus?.disconnect();
    this.source.bus = null;
    for (const group of this.groups) {
      this.forget(group);
      for (const osc of group.oscs) osc.stop();
    }
    this.held.clear();
  }
};
