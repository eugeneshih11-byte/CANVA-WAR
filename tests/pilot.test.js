"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../pilot.js");
const { Pilot } = globalThis;
const body = { x: 60, y: 60, width: 40, height: 40 };

test("each fifth weapon kill leaves bounded salvage with ten seconds of active lifetime", () => {
  const pilot = Pilot.create();
  for (let i = 0; i < 15; i++) Pilot.recordKill(pilot, body);
  assert.deepEqual(pilot.drops.map(d => d.kind), ["energy", "energy", "repair"]);
  assert.equal(pilot.energy, 95);
  const player = { ...body, hp: 4, maxHp: 5 };
  assert.deepEqual(Pilot.collect(pilot, { ...player, x: 117 }), []);
  assert.deepEqual(Pilot.collect(pilot, player), ["repair", "energy"]);
  assert.equal(player.hp, 5);
  assert.equal(pilot.energy, 100);
  assert.equal(pilot.collected, 2);
  assert.equal(pilot.drops.length, 1);
  for (let i = 0; i < 100; i++) Pilot.recordKill(pilot, body);
  assert.equal(pilot.drops.length, 12);
  Pilot.tick(pilot, 9.9);
  assert.equal(pilot.drops.length, 12);
  Pilot.tick(pilot, 0.11);
  assert.equal(pilot.drops.length, 0);
});

test("Starburst echoes once, cannot charge itself, and its kills still count toward shields", () => {
  const pilot = Pilot.create("nova"), player = { ...body, hp: 5, maxHp: 5 };
  assert.equal(Pilot.activate(pilot, player), false);
  pilot.energy = 100;
  assert.equal(Pilot.activate(pilot, player), true);
  assert.equal(Pilot.tick(pilot, 0.29).echo, false);
  assert.equal(Pilot.tick(pilot, 0.02).echo, true);
  assert.equal(Pilot.tick(pilot, 1).echo, false);
  for (let i = 0; i < 35; i++) Pilot.recordKill(pilot, body, "nova");
  assert.equal(pilot.energy, 0);
  assert.equal(pilot.drops.length, 0);
  assert.equal(pilot.shield, true);
  assert.equal(pilot.bestChain, 35);
  Pilot.tick(pilot, 1, true);
  assert.equal(pilot.energy, 3);
});

test("Comet refreshes dash and defers energy pickups while boosted", () => {
  const pilot = Pilot.create(), player = { ...body, hp: 4, maxHp: 5 };
  Pilot.dash(pilot, 1, 0);
  pilot.energy = 100;
  Pilot.activate(pilot, player);
  assert.equal(pilot.cooldown, 0);
  for (let i = 0; i < 5; i++) Pilot.recordKill(pilot, body);
  assert.equal(pilot.energy, 0);
  assert.deepEqual(Pilot.collect(pilot, player), []);
  Pilot.tick(pilot, 4);
  assert.deepEqual(Pilot.collect(pilot, player), ["energy"]);
  assert.equal(pilot.energy, 20);
});
