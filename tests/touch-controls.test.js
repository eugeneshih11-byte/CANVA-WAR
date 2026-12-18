const test = require("node:test");
const assert = require("node:assert/strict");
const TouchControls = require("../touch-controls.js");

function fixture() {
  const doc = new EventTarget();
  const canvas = new EventTarget();
  const buttons = { touchDash: new EventTarget(), touchSwap: new EventTarget(), touchPause: new EventTarget(),
    touchPower: new EventTarget(), touchKit: new EventTarget(),
    flightPad: Object.assign(new EventTarget(), { append(node) { this.ring = node; } }) };
  const stage = { append(node) { this.ring = node; }, getBoundingClientRect: () => ({ left: 10, top: 25 }) };
  doc.createElement = () => ({ style: {}, setAttribute() {}, append(node) { this.knob = node; } });
  doc.getElementById = id => buttons[id];
  canvas.ownerDocument = doc;
  canvas.parentElement = stage;
  canvas.setPointerCapture = id => { canvas.captured = id; };
  canvas.releasePointerCapture = () => { canvas.captured = null; };
  const events = [];
  const controls = TouchControls.bind(canvas, {
    active: () => !doc.paused,
    move: (...args) => events.push(args),
    dash: () => events.push("dash"), deploy: () => events.push("deploy"),
    power: () => events.push("power"),
    swap: () => events.push("swap"),
    pause: () => { doc.paused = true; events.push("pause"); }
  });
  return { canvas, stage, doc, controls, events, ...buttons };
}

function pointer(target, type, pointerId, clientX = 100, clientY = 150, pointerType = "touch") {
  const event = Object.assign(new Event(type, { cancelable: true }), {
    pointerId, clientX, clientY, pointerType
  });
  target.dispatchEvent(event);
  return event;
}

test("a touch can deploy once while the other thumb keeps steering", () => {
  const { canvas, touchKit, controls, events } = fixture();
  pointer(canvas, "pointerdown", 1);
  pointer(touchKit, "pointerdown", 2);
  pointer(touchKit, "click", 2);
  assert.equal(controls.held, true);
  assert.equal(events.filter(x => x === "deploy").length, 1);
});

test("touch drag starts assist at rest, filters jitters, and steers without a diagonal speed boost", () => {
  const { canvas, doc, stage, controls, events } = fixture();
  pointer(canvas, "pointerdown", 1);
  assert.equal(controls.held, true);
  assert.equal(canvas.captured, 1);
  assert.equal(stage.ring.hidden, false);
  assert.deepEqual(events.at(-1), [0, 0, true]);
  pointer(canvas, "pointermove", 1, 102, 147);
  assert.deepEqual(events.at(-1), [0, 0, true]);
  pointer(canvas, "pointermove", 1, 160, 230);
  assert.deepEqual(events.at(-1), [.6, .8, true]);
  pointer(doc, "pointerup", 1);
  assert.deepEqual(events.at(-1), [0, 0, false]);
  assert.equal(controls.held, false);
  assert.equal(stage.ring.hidden, true);
  assert.equal(canvas.captured, null);
});

test("the portrait steering pad shares one joystick and never steals the arena pointer", () => {
  const { canvas, doc, controls, events, flightPad } = fixture();
  pointer(flightPad, "pointerdown", 5);
  pointer(canvas, "pointerdown", 2);
  pointer(flightPad, "pointermove", 5, 20, 150);
  assert.equal(controls.held, true);
  assert.equal(flightPad.ring.hidden, false);
  assert.deepEqual(events.at(-1), [-1, 0, true]);
  pointer(doc, "pointerup", 5);
  assert.equal(flightPad.ring.hidden, true);
  assert.equal(controls.held, false);
});

test("another thumb can use skills, dash, swap or pause without taking steering ownership", () => {
  const { canvas, doc, controls, events, touchDash, touchSwap, touchPower, touchPause } = fixture();
  pointer(canvas, "pointerdown", 1);
  pointer(canvas, "pointerdown", 2);
  pointer(canvas, "pointermove", 2, 250, 250);
  pointer(touchDash, "pointerdown", 3);
  pointer(doc, "pointerup", 3);
  pointer(touchSwap, "pointerdown", 4);
  pointer(doc, "pointercancel", 4);
  pointer(touchPower, "pointerdown", 8);
  pointer(touchPower, "click", 8);
  assert.deepEqual(events, [[0, 0, true], "dash", "swap", "power"]);
  assert.equal(controls.held, true);
  pointer(touchPause, "pointerdown", 5);
  pointer(touchDash, "pointerdown", 6);
  pointer(canvas, "pointerdown", 7);
  assert.equal(controls.held, false);
  assert.deepEqual(events.slice(4), [[0, 0, false], "pause"]);
});

test("cancellation, lost capture and hidden documents clear steering exactly once", () => {
  for (const reason of ["pointercancel", "lostpointercapture", "visibilitychange"]) {
    const { canvas, doc, controls, events } = fixture();
    canvas.setPointerCapture = () => { throw new Error("capture unavailable"); };
    pointer(canvas, "pointerdown", 2);
    doc.hidden = reason === "visibilitychange";
    pointer(reason === "lostpointercapture" ? canvas : doc, reason, 2);
    pointer(doc, "pointerup", 2);
    controls.clear();
    assert.deepEqual(events, [[0, 0, true], [0, 0, false]], reason);
  }
});

test("mouse and pen aiming are untouched, and missing game DOM remains inert", () => {
  const { canvas, touchDash, controls, events } = fixture();
  for (const type of ["pen", "mouse"]) {
    assert.equal(pointer(canvas, "pointerdown", 1, 50, 50, type).defaultPrevented, false);
    pointer(touchDash, "pointerdown", 2, 50, 50, type);
  }
  assert.deepEqual(events, []);
  pointer(touchDash, "click", 1, 50, 50, "touch");
  assert.deepEqual(events, []);
  pointer(touchDash, "click", 2, 50, 50, "mouse");
  assert.deepEqual(events, ["dash"]);
  assert.equal(controls.held, false);
  const inert = TouchControls.bind({}, {});
  inert.clear();
  assert.equal(inert.held, false);
});
