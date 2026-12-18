const test = require("node:test");
const assert = require("node:assert/strict");
const Audio = require("../audio.js");

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), values };
}

class FakeNode { connect() {} }
class FakeGain extends FakeNode {
  constructor() {
    super();
    this.gain = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {},
      cancelScheduledValues() {}, linearRampToValueAtTime() {} };
  }
}
class FakeOscillator extends FakeNode { constructor() { super(); this.frequency = {}; } start() {} stop() {} }
class FakeContext {
  constructor() { this.state = "suspended"; this.currentTime = 1; this.destination = {}; }
  createGain() { return new FakeGain(); }
  createOscillator() { return new FakeOscillator(); }
  createStereoPanner() { const node = new FakeNode(); node.pan = {}; return node; }
  async resume() { this.state = "running"; }
}

class BufferContext extends FakeContext {
  constructor() {
    super();
    this.sampleRate = 44100;
    this.sources = [];
    BufferContext.instance = this;
  }
  createBuffer(channels, frames, rate) {
    const data = new Float32Array(frames);
    return { getChannelData: () => data, duration: frames / rate };
  }
  createBufferSource() {
    const source = new FakeNode();
    source.start = (at, offset) => { source.startedAt = at; source.offset = offset; };
    source.stop = at => { source.stoppedAt = at; };
    this.sources.push(source);
    return source;
  }
}

test("audio has no autoplay and unlock is gesture-driven", async () => {
  const manager = Audio.createAudioManager({ AudioContext: FakeContext, storage: storage() });
  assert.equal(manager.isUnlocked(), false);
  assert.equal(manager.play("playerFire"), false);
  assert.equal(await manager.unlock(), true);
  assert.equal(manager.play("playerFire"), true);
});

test("audio settings persist separately and master mute works", async () => {
  const store = storage();
  const manager = Audio.createAudioManager({ AudioContext: FakeContext, storage: store });
  await manager.unlock();
  manager.setSettings({ masterMuted: true, masterVolume: 0.4, sfxVolume: 0.3 });
  assert.equal(manager.play("victory"), false);
  assert.deepEqual(JSON.parse(store.values.get(Audio.SETTINGS_KEY)),
    { masterMuted: true, masterVolume: 0.4, sfxVolume: 0.3, musicVolume: Audio.DEFAULT_SETTINGS.musicVolume });
  assert.notEqual(Audio.SETTINGS_KEY, "canva-war-save");
});

test("required cue mapping is complete and retrigger/concurrency suppress spam", async () => {
  const required = ["playerFire", "weaponHit", "enemyKill", "playerDamage", "levelUp", "waveComing",
    "enemyIntroduction", "bossIncoming", "death", "victory", "interceptorTelegraph", "interceptorCharge",
    "tankSlamTelegraph", "tankSlamImpact", "gunnerBurst", "artilleryWarning", "artilleryImpact", "denierCast",
    "supportLinkOn", "supportLinkOff", "trapperArm", "trapperTrigger", "tetherConnect", "tetherBreak",
    "burstFire", "executionRound", "doubleTap"];
  assert.deepEqual(required.filter(name => !Audio.CUES[name]), []);
  const manager = Audio.createAudioManager({ AudioContext: FakeContext, storage: storage() });
  await manager.unlock();
  assert.equal(manager.play("weaponHit"), true);
  assert.equal(manager.play("weaponHit"), false);
});

test("world cue accepts camera-relative pan and UI cue remains non-spatial", async () => {
  const manager = Audio.createAudioManager({ AudioContext: FakeContext, storage: storage() });
  await manager.unlock();
  assert.equal(manager.play("gunnerBurst", { world: true, pan: -0.8 }), true);
  assert.equal(manager.play("levelUp"), true);
});

test("global voice priority preserves critical cues under low-priority saturation", async () => {
  const manager = Audio.createAudioManager({ AudioContext: FakeContext, storage: storage() });
  await manager.unlock();
  for (let index = 0; index < Audio.LIMITS.globalConcurrency; index++) {
    assert.equal(manager.play("playerFire", { concurrency: 20, retrigger: 0 }), true);
  }
  assert.equal(manager.play("playerFire", { concurrency: 20, retrigger: 0 }), false);
  assert.equal(manager.play("death"), true);
});

test("procedural arcade cues contain finite, click-free audio and reuse their buffers on repeat", async () => {
  const manager = Audio.createAudioManager({ AudioContext: BufferContext, storage: storage() });
  await manager.unlock();
  const context = BufferContext.instance;
  for (const name of ["playerFire", "scatterFire", "piercerFire", "burstFire", "launcherFire",
    "arcBladeSweep", "enemyKill", "levelUp", "streak", "dash", "dashReady", "launcherExplosion",
    "playerDamage", "weaponHit", "piercerHit", "waveComing", "bossIncoming", "death", "victory",
    "weaponSwitch", "doubleTap", "executionRound", "pickup", "repair", "nova", "overdrive"]) {
    assert.equal(manager.play(name), true, name);
    const source = context.sources.at(-1);
    const data = source.buffer.getChannelData(0);
    assert.ok(data.some(sample => Math.abs(sample) > .05), name);
    assert.ok(data.every(sample => Number.isFinite(sample) && Math.abs(sample) < 1), name);
    assert.ok(Math.abs(data[0]) < .001 && Math.abs(data.at(-1)) < .001, name);
    assert.ok(source.stoppedAt > context.currentTime);
    context.currentTime += 1;
    assert.equal(manager.play(name), true);
    assert.notEqual(context.sources.at(-1), source);
    assert.equal(context.sources.at(-1).buffer, source.buffer);
    context.currentTime += 1;
  }
});

test("a priority alert can preempt a layered cue and free its per-cue slot immediately", async () => {
  const manager = Audio.createAudioManager({ AudioContext: BufferContext, storage: storage() });
  await manager.unlock();
  const context = BufferContext.instance;
  assert.equal(manager.play("playerFire", { concurrency: 1 }), true);
  for (let i = 1; i < Audio.LIMITS.globalConcurrency; i++) {
    assert.equal(manager.play("dash", { concurrency: 20, retrigger: 0 }), true);
  }
  assert.equal(manager.play("victory"), true);
  assert.equal(context.sources[0].stoppedAt, context.currentTime);
  assert.equal(manager.play("playerFire", { concurrency: 1, retrigger: 0, priority: 4 }), true);
});

test("music unlocks on gesture, changes arrangement once per mode and resumes its bar after pause", async () => {
  const manager = Audio.createAudioManager({ AudioContext: BufferContext, storage: storage() });
  manager.setMusic("menu");
  assert.equal(manager.isUnlocked(), false);
  await manager.unlock();
  const context = BufferContext.instance;
  const menu = context.sources[0];
  assert.equal(menu.loop, true);
  manager.setMusic("combat");
  manager.setMusic("combat");
  assert.equal(context.sources.length, 2);
  assert.ok(menu.stoppedAt <= context.currentTime + .1);
  const combat = context.sources[1];
  context.currentTime += combat.buffer.duration + 3.75;
  manager.setMusic("pause");
  assert.ok(combat.stoppedAt <= context.currentTime + .1);
  context.currentTime += 2;
  manager.setMusic("combat");
  assert.equal(context.sources[2].buffer, combat.buffer);
  assert.equal(context.sources[2].offset, 3.75);
  manager.setMusic("boss");
  const boss = context.sources.at(-1);
  assert.ok(boss.buffer.duration < combat.buffer.duration);
  for (const { buffer } of [menu, combat, boss]) {
    const samples = buffer.getChannelData(0);
    assert.ok(samples.some(value => Math.abs(value) > .015));
    assert.ok(samples.every(value => Number.isFinite(value) && Math.abs(value) < .35));
    assert.ok(Math.abs(samples.at(-1) - samples[0]) < .01);
  }
  manager.setMusic("off");
  assert.ok(boss.stoppedAt <= context.currentTime + .1);
  manager.setMusic("boss");
  assert.equal(context.sources.at(-1).offset, 0);
});

test("old audio settings gain an independent music level and muted loops release their voices", async () => {
  const store = storage({ [Audio.SETTINGS_KEY]: '{"masterMuted":true,"sfxVolume":0.4}' });
  const manager = Audio.createAudioManager({ AudioContext: BufferContext, storage: store });
  manager.setMusic("combat");
  await manager.unlock();
  const context = BufferContext.instance;
  assert.equal(context.sources.length, 0);
  assert.equal(manager.getSettings().musicVolume, Audio.DEFAULT_SETTINGS.musicVolume);
  manager.setSettings({ masterMuted: false, musicVolume: "0.55" });
  assert.equal(manager.buses().music.gain.value, .55);
  assert.equal(manager.buses().sfx.gain.value, .4);
  assert.equal(Audio.loadSettings(store).musicVolume, .55);
  assert.equal(context.sources.length, 1);
  manager.setSettings({ musicVolume: 0 });
  assert.ok(context.sources[0].stoppedAt <= context.currentTime + .1);
  assert.equal(manager.play("playerFire"), true);
  manager.setSettings({ musicVolume: 2 });
  assert.equal(manager.getSettings().musicVolume, 1);
  const resumed = context.sources.at(-1);
  assert.equal(resumed.loop, true);
  manager.setSettings({ masterMuted: true });
  assert.ok(resumed.stoppedAt <= context.currentTime + .1);
  assert.equal(manager.play("playerFire"), false);
});

test("pausing while a browser track is rendering prevents stale music from starting", async () => {
  const queue = [];
  let clock = 0;
  const browser = { requestAnimationFrame: callback => queue.push(callback),
    performance: { now: () => clock += 2 } };
  require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("../audio.js"), "utf8"), browser);
  const manager = browser.CanvaWarAudio.createAudioManager({ AudioContext: BufferContext, storage: storage() });
  await manager.unlock();
  const context = BufferContext.instance;
  manager.setMusic("combat");
  manager.setMusic("combat");
  assert.equal(queue.length, 1);
  manager.setMusic("pause");
  queue.shift()();
  assert.equal(queue.length, 0);
  assert.equal(context.sources.length, 0);
  manager.setMusic("boss");
  for (let frame = 0; queue.length && frame < 250; frame++) queue.shift()();
  assert.equal(queue.length, 0);
  assert.equal(context.sources.length, 1);
  assert.equal(context.sources[0].loop, true);
});
