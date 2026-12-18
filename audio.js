// Resilient, procedural Web Audio foundation. No context is created before a user gesture.
(function (global) {
  const SETTINGS_KEY = "canva-war-settings";
  const DEFAULT_SETTINGS = Object.freeze({ masterMuted: false, masterVolume: 0.75, sfxVolume: 0.75,
    musicVolume: 0.35 });
  const CUES = Object.freeze({
    playerFire: [520, 0.08, "triangle", 0], weaponHit: [170, 0.05, "triangle", 1], enemyKill: [240, 0.17, "triangle", 1],
    playerDamage: [95, 0.18, "sawtooth", 4], levelUp: [760, 0.45, "sine", 4], waveComing: [330, 0.32, "square", 5],
    enemyIntroduction: [440, 0.18, "sine", 4], bossIncoming: [70, 0.55, "sawtooth", 6], death: [110, 0.60, "triangle", 6],
    victory: [880, 0.95, "sine", 6], interceptorTelegraph: [610, 0.15, "square", 5], interceptorCharge: [180, 0.12, "sawtooth", 4],
    tankSlamTelegraph: [130, 0.26, "sine", 5], tankSlamImpact: [65, 0.28, "square", 5], gunnerBurst: [410, 0.08, "square", 2],
    artilleryWarning: [740, 0.35, "sine", 5], artilleryImpact: [55, 0.34, "sawtooth", 5], denierCast: [280, 0.20, "triangle", 3],
    supportLinkOn: [660, 0.12, "sine", 2], supportLinkOff: [390, 0.10, "sine", 2], trapperArm: [820, 0.08, "square", 2],
    trapperTrigger: [150, 0.20, "square", 4], tetherConnect: [560, 0.15, "sine", 3], tetherBreak: [220, 0.12, "triangle", 3],
    scatterFire: [260, 0.14, "sawtooth", 2], piercerFire: [690, 0.17, "square", 2],
    piercerHit: [115, 0.08, "triangle", 2], burstFire: [470, 0.055, "square", 2],
    executionRound: [920, 0.11, "triangle", 4], doubleTap: [690, 0.06, "square", 3],
    launcherFire: [145, 0.20, "sawtooth", 3], launcherExplosion: [58, 0.31, "square", 4],
    arcBladeSweep: [780, 0.19, "sawtooth", 3], weaponSwitch: [620, 0.075, "sine", 1],
    dash: [350, 0.19, "triangle", 3], dashReady: [880, 0.13, "sine", 1],
    streak: [660, 0.28, "sine", 3], nova: [120, .58, "triangle", 5],
    pickup: [784, .16, "sine", 2], repair: [523, .36, "sine", 3],
    overdrive: [330, .48, "triangle", 4]
  });
  const LIMITS = Object.freeze({ defaultConcurrency: 4, lowConcurrency: 2, globalConcurrency: 12, retrigger: 0.035 });

  // Each recipe is mixed once into one mono voice. Layers share the same pan,
  // volume and priority, even when a cue contains several notes.
  // tone(start seconds, duration, initial Hz, final Hz, level)
  // noise(duration, low-pass Hz, level, attack seconds)
  const SOUNDS = {
    playerFire(tone) {
      tone(0, .08, 630, 180, .58);
      tone(0, .038, 1180, 370, .13);
    },
    scatterFire(tone, noise) {
      tone(0, .14, 260, 68, .78);
      noise(.115, 3500, .56, .001);
    },
    piercerFire(tone) {
      tone(0, .17, 1230, 240, .56);
      tone(.012, .12, 610, 117, .29);
    },
    burstFire(tone, noise) {
      tone(0, .055, 460, 126, .58);
      noise(.023, 4100, .31, .001);
    },
    doubleTap(tone) {
      tone(0, .06, 690, 190, .54);
      tone(.012, .048, 1035, 525, .18);
    },
    executionRound(tone) {
      tone(0, .11, 250, 74, .56);
      tone(.008, .102, 880, 1320, .24);
    },
    launcherFire(tone, noise) {
      tone(0, .20, 215, 58, .78);
      noise(.17, 1650, .45, .023);
    },
    launcherExplosion(tone, noise) {
      tone(0, .31, 144, 43, .72);
      noise(.26, 2400, .55, .002);
    },
    arcBladeSweep(tone, noise) {
      noise(.19, 4600, .58, .046);
      tone(.023, .13, 285, 1030, .27);
      tone(.052, .138, 1560, 1510, .14);
    },
    weaponHit(tone, noise) {
      tone(0, .05, 310, 112, .48);
      noise(.028, 3200, .46, .001);
    },
    piercerHit(tone) {
      tone(0, .08, 410, 87, .55);
      tone(0, .058, 1510, 1020, .15);
    },
    enemyKill(tone, noise) {
      tone(0, .10, 235, 75, .67);
      noise(.065, 2100, .38, .002);
      tone(.03, .14, 725, 988, .31);
    },
    playerDamage(tone, noise) {
      tone(0, .18, 220, 62, .79);
      tone(.038, .142, 165, 55, .45);
      noise(.08, 1800, .41, .001);
    },
    dash(tone, noise) {
      noise(.19, 3100, .68, .025);
      tone(0, .16, 428, 68, .46);
    },
    dashReady(tone) {
      tone(0, .13, 880, 880, .17);
      tone(.036, .094, 1320, 1320, .11);
    },
    streak(tone) {
      tone(0, .14, 659, 659, .37);
      tone(.057, .223, 988, 988, .36);
    },
    pickup(tone) {
      tone(0, .082, 784, 784, .32);
      tone(.038, .122, 1047, 1047, .28);
    },
    repair(tone) {
      tone(0, .21, 392, 523, .44);
      tone(.082, .278, 659, 659, .36);
      tone(.15, .21, 784, 784, .22);
    },
    overdrive(tone) {
      tone(0, .48, 110, 440, .6);
      tone(.035, .445, 165, 660, .38);
      tone(.13, .35, 440, 880, .28);
    },
    nova(tone, noise) {
      tone(0, .11, 160, 880, .48);
      tone(.06, .52, 168, 41, .86);
      tone(.075, .39, 320, 82, .32);
      noise(.48, 4900, .66, .09);
    },
    weaponSwitch(tone) {
      tone(0, .05, 410, 180, .38);
      tone(.028, .047, 685, 610, .24);
    },
    waveComing(tone) {
      tone(0, .21, 330, 330, .60);
      tone(.11, .21, 494, 494, .58);
    },
    bossIncoming(tone, noise) {
      tone(0, .55, 130, 65, .77);
      tone(.16, .39, 196, 98, .54);
      noise(.52, 1100, .39, .065);
    },
    death(tone) {
      tone(0, .30, 330, 196, .55);
      tone(.13, .47, 196, 55, .64);
    },
    levelUp(tone) {
      tone(0, .18, 523, 523, .52);
      tone(.063, .19, 659, 659, .49);
      tone(.126, .21, 784, 784, .46);
      tone(.19, .26, 1047, 1047, .40);
    },
    victory(tone) {
      [392, 523, 659, 784, 1047].forEach((hz, index) =>
        tone(index * .10, index === 4 ? .55 : .29, hz, hz, .49));
      tone(.4, .55, 523, 523, .28);
    }
  };

  function renderSound(context, name) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(rate * CUES[name][1]), rate);
    const samples = buffer.getChannelData(0);
    function mix(start, duration, attack, level, sample) {
      const first = Math.round(start * rate);
      const length = Math.min(Math.round(duration * rate), samples.length - first);
      for (let i = 0; i < length; i++) {
        const tail = 1 - i / (length - 1);
        const envelope = Math.min(1, i / (attack * rate)) * tail * tail;
        samples[first + i] += level * envelope * sample(tail);
      }
    }
    function tone(start, duration, from, to, level) {
      let phase = 0;
      mix(start, duration, .002, level, tail => {
        const hz = to + (from - to) * tail * tail;
        phase += 2 * Math.PI * hz / rate;
        return Math.sin(phase);
      });
    }
    function noise(duration, cutoff, level, attack) {
      const alpha = 1 - Math.exp(-2 * Math.PI * cutoff / rate);
      // Private repeatable noise for the texture. Never draw from gameplay RNG.
      let bits = 0x3a945cd1, filtered = 0;
      mix(0, duration, attack, level, () => {
        bits ^= bits << 13;
        bits ^= bits >>> 17;
        bits ^= bits << 5;
        filtered += alpha * (bits / 0x80000000 - filtered);
        return filtered;
      });
    }
    SOUNDS[name](tone, noise);
    // Leave headroom when several textures land together at different device rates.
    let peak = .92;
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    if (peak > .92) {
      for (let i = 0; i < samples.length; i++) samples[i] *= .92 / peak;
    }
    return buffer;
  }

  // "Starflight" in A minor. Each bar is a bass note, a chord voicing and
  // an eighth-note melody. The second phrase answers the first an octave up.
  const chords = {
    Am: [33, 48, 52, 55, 59], F: [29, 48, 52, 57, 60],
    C: [36, 47, 52, 55, 62], G: [31, 47, 50, 52, 55],
    Dm: [38, 48, 53, 57, 64], E: [28, 47, 50, 56, 64]
  };
  const score = [
    ["Am", [69, 0, 72, 76, 0, 0, 74, 72]],
    ["F",  [69, 0, 0, 67, 0, 64, 0, 0]],
    ["C",  [67, 0, 0, 72, 0, 74, 76, 0]],
    ["G",  [71, 0, 67, 0, 0, 0, 0, 0]],
    ["Am", [69, 0, 72, 76, 0, 79, 0, 76]],
    ["F",  [77, 0, 0, 76, 0, 0, 72, 0]],
    ["Dm", [74, 0, 0, 72, 0, 69, 0, 0]],
    ["E",  [68, 0, 71, 0, 76, 0, 0, 0]],
    ["F",  [81, 0, 0, 79, 0, 76, 77, 0]],
    ["G",  [74, 0, 0, 71, 0, 0, 67, 0]],
    ["Am", [72, 0, 76, 0, 79, 0, 81, 0]],
    ["C",  [76, 0, 0, 74, 0, 0, 0, 0]],
    ["F",  [72, 0, 0, 76, 0, 77, 0, 76]],
    ["Dm", [74, 0, 0, 72, 0, 69, 0, 0]],
    ["G",  [71, 0, 0, 74, 0, 72, 71, 0]],
    ["E",  [68, 0, 0, 64, 0, 0, 0, 0]]
  ];

  // Render short instrument samples once per pitch and sequence them on an
  // exact frame grid. A native looping source keeps time without a JS timer.
  function* renderMusic(context, mode) {
    const menu = mode === "menu", boss = mode === "boss";
    const bpm = menu ? 96 : boss ? 144 : 120;
    const rate = 16000;
    const step = 15 * rate / bpm; // sixteenth note
    const buffer = context.createBuffer(1, Math.round(score.length * 16 * step), rate);
    const track = buffer.getChannelData(0);
    const samples = new Map();
    function note(voice, pitch) {
      const key = voice + pitch;
      if (samples.has(key)) return samples.get(key);
      const lengths = { pad: 16, bass: 1.85, lead: 4, arp: 1.4, kick: 1.7, snare: 1.3, hat: .52 };
      const data = new Float32Array(Math.round(lengths[voice] * step));
      const omega = 2 * Math.PI * 440 * 2 ** ((pitch - 69) / 12);
      let bits = 0x62ac1b7, previous = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / rate, tail = 1 - i / (data.length - 1), phase = omega * t;
        const attack = Math.min(1, t / (voice === "pad" ? .09 : .003));
        let sample;
        if (voice === "pad") {
          sample = (Math.sin(phase) + .7 * Math.sin(phase * 1.006)) * Math.min(1, tail * 3);
        } else if (voice === "bass") {
          sample = (Math.sin(phase) + .42 * Math.sin(phase * 2) + .2 * Math.sin(phase * 3)) * tail;
        } else if (voice === "lead" || voice === "arp") {
          sample = (Math.sin(phase) + .3 * Math.sin(phase * 3) + .15 * Math.sin(phase * 5)) * tail * tail;
        } else if (voice === "kick") {
          sample = Math.sin(2 * Math.PI * (52 * t + 2.7 * (1 - Math.exp(-45 * t)))) * tail * tail;
        } else {
          bits ^= bits << 13;
          bits ^= bits >>> 17;
          bits ^= bits << 5;
          const noise = bits / 0x80000000;
          sample = (voice === "hat" ? noise - previous : noise + .52 * Math.sin(phase)) * tail * tail;
          previous = noise;
        }
        data[i] = sample * attack;
      }
      samples.set(key, data);
      return data;
    }
    function play(voice, pitch, at, gain) {
      const wave = note(voice, pitch), start = Math.round(at * step);
      // Wrap echoes across the seam of the loop.
      for (let i = 0; i < wave.length; i++) track[(start + i) % track.length] += wave[i] * gain;
    }
    for (const [bar, [chord, melody]] of score.entries()) {
      const [root, ...voicing] = chords[chord];
      const start = bar * 16;
      for (const pitch of voicing) {
        play("pad", pitch, start, menu ? .009 : .006);
        yield;
      }
      for (const [index, pitch] of melody.entries()) {
        const at = start + index * 2;
        if (pitch) {
          play("lead", pitch, at, menu ? .028 : .036);
          play("lead", pitch, at + 3, .008);
        }
        if (menu && index % 2) continue;
        const octave = [0, 12, 0, 7, 0, 12, 7, 12][index];
        play("bass", root + octave, at, index % 2 ? .027 : .048);
        if (boss || (!menu && bar >= 8)) {
          play("arp", voicing[[0, 2, 1, 3][index % 4]] + 12, at + 1, boss ? .022 : .012);
        }
        yield;
      }
      if (menu) continue;
      for (const beat of boss ? [0, 4, 8, 10, 12] : [0, 4, 8, 12]) play("kick", 0, start + beat, .068);
      for (const beat of [4, 12]) play("snare", 55, start + beat, .043);
      for (let beat = 2; beat < 16; beat += 4) {
        play("hat", 0, start + beat, .023);
        if (boss || bar % 4 === 3) play("hat", 0, start + beat + 1, .011);
      }
      if (bar % 4 === 3) {
        play("snare", 55, start + 14, .025);
        play("snare", 55, start + 15, .032);
      }
    }
    return buffer;
  }

  function loadSettings(storage = global.localStorage) {
    try {
      const value = JSON.parse(storage?.getItem(SETTINGS_KEY));
      if (!value || typeof value !== "object") return { ...DEFAULT_SETTINGS };
      const masterVolume = Number(value.masterVolume), sfxVolume = Number(value.sfxVolume);
      const musicVolume = Number(value.musicVolume);
      return { masterMuted: Boolean(value.masterMuted),
        masterVolume: Number.isFinite(masterVolume) ? Math.max(0, Math.min(1, masterVolume)) : DEFAULT_SETTINGS.masterVolume,
        sfxVolume: Number.isFinite(sfxVolume) ? Math.max(0, Math.min(1, sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
        musicVolume: Number.isFinite(musicVolume) ? Math.max(0, Math.min(1, musicVolume)) : DEFAULT_SETTINGS.musicVolume };
    } catch { return { ...DEFAULT_SETTINGS }; }
  }

  function createAudioManager(options = {}) {
    const storage = options.storage ?? global.localStorage;
    const settings = loadSettings(storage);
    let context = null, master = null, sfx = null, music = null;
    const buffers = new Map(), lastPlayed = new Map();
    const tracks = new Map();
    let requestedMusic = "off", playing = null, paused = null, rendering = null;
    let activeVoices = [];
    const AudioContextClass = options.AudioContext || global.AudioContext || global.webkitAudioContext;

    function persist() { try { storage?.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* optional */ } }
    function prepareTrack(mode) {
      // Slice first use across frames so entering a new encounter won't stall input.
      const renderer = renderMusic(context, mode);
      rendering = { mode, renderer };
      function nextSlice() {
        if (rendering?.renderer !== renderer) return;
        try {
          const frame = global.requestAnimationFrame;
          const deadline = frame ? global.performance.now() + 4 : Infinity;
          let result;
          do {
            result = renderer.next();
          } while (!result.done && (!frame || global.performance.now() < deadline));
          if (!result.done) {
            global.requestAnimationFrame(nextSlice);
            return;
          }
          tracks.set(mode, result.value);
          rendering = null;
          syncMusic();
        } catch { rendering = null; }
      }
      nextSlice();
    }
    function syncMusic() {
      try {
        if (!context || !context.createBufferSource || !context.createBuffer) return;
        const mode = requestedMusic;
        const silent = mode === "pause" || mode === "off" || settings.masterMuted ||
          !settings.masterVolume || !settings.musicVolume;
        if (mode === "off") paused = null;
        if (silent || rendering?.mode !== mode) rendering = null;
        if (!silent && playing?.mode === mode) return;
        if (playing) {
          const now = context.currentTime;
          const { source, fade, start, offset } = playing;
          if (mode !== "off") paused = { mode: playing.mode, offset: (offset + now - start) % source.buffer.duration };
          fade.gain.cancelScheduledValues(now);
          fade.gain.setValueAtTime(fade.gain.value, now);
          fade.gain.linearRampToValueAtTime(0, now + .045);
          source.stop(now + .045);
          playing = null;
        }
        if (silent || context.state !== "running" || rendering) return;
        if (!tracks.has(mode)) return prepareTrack(mode);
        const source = context.createBufferSource(), fade = context.createGain();
        source.buffer = tracks.get(mode);
        source.loop = true;
        source.connect(fade);
        fade.connect(music);
        const start = context.currentTime;
        const offset = paused?.mode === mode ? paused.offset : 0;
        fade.gain.setValueAtTime(0, start);
        fade.gain.linearRampToValueAtTime(1, start + .08);
        source.start(start, offset);
        playing = { source, fade, mode, start, offset };
        paused = null;
      } catch { /* Optional music must never interrupt SFX or gameplay. */ }
    }
    function setMusic(mode) {
      if (!["menu", "combat", "boss", "pause", "off"].includes(mode)) return false;
      requestedMusic = mode;
      syncMusic();
      return true;
    }
    function apply() {
      if (!master || !sfx) return;
      master.gain.value = settings.masterMuted ? 0 : settings.masterVolume;
      sfx.gain.value = settings.sfxVolume;
      music.gain.value = settings.musicVolume;
    }
    async function unlock() {
      try {
        if (!context) {
          if (!AudioContextClass) return false;
          context = new AudioContextClass();
          master = context.createGain(); sfx = context.createGain(); music = context.createGain();
          sfx.connect(master); music.connect(master); master.connect(context.destination); apply();
        }
        if (context.state === "suspended") await context.resume();
        syncMusic();
        return context.state === "running";
      } catch { return false; }
    }
    function setSettings(next) {
      if (Object.hasOwn(next, "masterMuted")) settings.masterMuted = Boolean(next.masterMuted);
      for (const key of ["masterVolume", "sfxVolume", "musicVolume"]) if (Object.hasOwn(next, key)) {
        settings[key] = Math.max(0, Math.min(1, Number(next[key]) || 0));
      }
      apply(); syncMusic(); persist(); return { ...settings };
    }
    function play(name, options = {}) {
      try {
        const cue = CUES[name];
        if (!cue || !context || context.state !== "running" || settings.masterMuted) return false;
        const now = context.currentTime;
        activeVoices = activeVoices.filter(voice => voice.end > now);
        const retrigger = options.retrigger ?? LIMITS.retrigger;
        if (now - (lastPlayed.get(name) ?? -Infinity) < retrigger) return false;
        const concurrency = options.concurrency ?? (cue[3] <= 1 ? LIMITS.lowConcurrency : LIMITS.defaultConcurrency);
        if (activeVoices.filter(voice => voice.name === name).length >= concurrency) return false;
        const priority = options.priority ?? cue[3];
        if (activeVoices.length >= LIMITS.globalConcurrency) {
          const lowest = activeVoices.reduce((candidate, voice) =>
            voice.priority < candidate.priority ? voice : candidate, activeVoices[0]);
          if (!lowest || priority <= lowest.priority) return false;
          try { lowest.source.stop(now); } catch { /* An already-ended voice is harmless. */ }
          activeVoices = activeVoices.filter(voice => voice !== lowest);
        }
        const gain = context.createGain();
        let destination = sfx;
        if (options.world && typeof context.createStereoPanner === "function") {
          const panner = context.createStereoPanner();
          panner.pan.value = Math.max(-1, Math.min(1, options.pan || 0));
          gain.connect(panner); panner.connect(sfx); destination = null;
        }
        if (destination) gain.connect(destination);
        const volume = Math.max(0, Math.min(1, options.volume ?? 0.16));
        let source;
        if (SOUNDS[name] && context.createBufferSource && context.createBuffer) {
          if (!buffers.has(name)) buffers.set(name, renderSound(context, name));
          source = context.createBufferSource();
          source.buffer = buffers.get(name);
          gain.gain.value = volume;
        } else {
          source = context.createOscillator();
          source.type = cue[2]; source.frequency.value = cue[0];
          gain.gain.setValueAtTime(volume, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + cue[1]);
        }
        source.connect(gain);
        source.start(now); source.stop(now + cue[1]);
        lastPlayed.set(name, now);
        activeVoices.push({ name, source, end: now + cue[1], priority });
        return true;
      } catch { return false; }
    }
    return Object.freeze({ unlock, play, setMusic, setSettings, getSettings: () => ({ ...settings }),
      isUnlocked: () => Boolean(context && context.state === "running"), cues: CUES,
      buses: () => ({ master, sfx, music }) });
  }

  const api = Object.freeze({ SETTINGS_KEY, DEFAULT_SETTINGS, CUES, LIMITS, loadSettings, createAudioManager });
  global.CanvaWarAudio = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
