const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../campaign-ui.js"), "utf8");

function mountChart(cleared, { stageDetails, art } = {}) {
  const document = {
    createElement(tagName) {
      const node = {
        tagName,
        ownerDocument: document,
        children: [],
        dataset: {},
        attributes: {},
        listeners: {},
        classList: { add() {} },
        append(...children) { this.children.push(...children); },
        prepend(...children) { this.children.unshift(...children); },
        replaceChildren(...children) { this.children = children; },
        setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener(type, listener) { this.listeners[type] = listener; },
        click() {
          if (!this.disabled) this.listeners.click();
        },
        focus() { document.activeElement = this; },
        getContext() { return { clearRect() {}, canvas: this }; }
      };
      return node;
    }
  };
  const window = { ArenaArt: art };
  vm.runInNewContext(source, { window });

  const container = document.createElement("section");
  const launches = [];
  let backs = 0;
  const view = window.CampaignUI.mount(container, {
    onBack: () => { backs += 1; },
    onLaunch: (stage) => launches.push(stage)
  });

  const chapters = Array.from({ length: 20 }, (_, chapterIndex) => ({
    name: `Sector ${chapterIndex + 1}`,
    region: "Outer Reach",
    stages: Array.from({ length: 5 }, (_, stageIndex) => {
      const number = 5 * chapterIndex + stageIndex + 1;
      return { number, title: `Mission ${number}`, boss: `Boss ${number}`, unlocks: [`Reward ${number}`],
        ...stageDetails?.(number) };
    })
  }));

  function find(predicate, root = container) {
    if (predicate(root)) return root;
    for (const child of root.children) {
      const result = find(predicate, child);
      if (result) return result;
    }
  }

  view.render({ cleared, chapters });
  return {
    byId: (id) => find((node) => node.id === id),
    byClass: (className) => find((node) => node.className === className),
    chapter: (number) => find((node) => node.dataset.chapter === number),
    stage: (number) => find((node) => node.dataset.stage === number),
    render: (nextCleared) => view.render({ cleared: nextCleared, chapters }),
    launches,
    activeElement: () => document.activeElement,
    backs: () => backs
  };
}

test("all 100 stage numbers appear in chapter order and a fresh campaign launches stage 1", () => {
  const chart = mountChart(0);
  const chapterList = chart.byClass("campaign-atlas-list");
  const numbers = chapterList.children.flatMap(({ children: [button] }) =>
    button.children[1].children.map(({ textContent }) => Number(textContent))
  );
  assert.deepEqual(numbers, Array.from({ length: 100 }, (_, index) => index + 1));
  assert.equal(chart.chapter(1).attributes["aria-pressed"], "true");
  assert.equal(chart.stage(1).dataset.state, "active");
  chart.byId("campaignLaunch").click();
  chart.byId("campaignBack").click();
  assert.deepEqual(chart.launches, [1]);
  assert.equal(chart.backs(), 1);
});

test("clearing a finale opens the next chapter and prior chapters replay from their first stage", () => {
  const chart = mountChart(4);
  assert.equal(chart.chapter(2).dataset.state, "locked");
  assert.equal(chart.stage(5).attributes["aria-pressed"], "true");
  chart.render(5);
  assert.equal(chart.chapter(2).attributes["aria-pressed"], "true");
  assert.equal(chart.stage(6).dataset.state, "active");
  chart.byId("campaignLaunch").click();
  chart.chapter(1).click();
  assert.equal(chart.byId("campaignLaunch").textContent, "Replay chapter");
  chart.byId("campaignLaunch").click();
  assert.deepEqual(chart.launches, [6, 1]);
});

test("keyboard navigation previews locked chapters and stages while enforcing the launch gate", () => {
  const chart = mountChart(8);
  const list = chart.byClass("campaign-atlas-list");
  let prevented = false;
  list.listeners.keydown({
    target: chart.chapter(2),
    key: "ArrowRight",
    preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(chart.activeElement(), chart.chapter(3));
  assert.equal(chart.chapter(3).tabIndex, 0);
  const launch = chart.byId("campaignLaunch");
  assert.equal(launch.disabled, true);
  launch.listeners.click();
  assert.deepEqual(chart.launches, []);
  const route = chart.byClass("campaign-route");
  route.listeners.keydown({
    target: chart.stage(11),
    key: "End",
    preventDefault() {}
  });
  assert.equal(chart.activeElement(), chart.stage(15));
  assert.equal(chart.byClass("campaign-stage-title").textContent, "Mission 15");
  assert.equal(chart.byClass("campaign-boss").children[1].textContent, "Boss 15");
  assert.equal(chart.byClass("campaign-rewards").children[0].textContent, "Reward 15");
});

test("selecting a later stage changes the briefing while the chapter launch retains its entry stage", () => {
  const chart = mountChart(98);
  assert.equal(chart.chapter(20).attributes["aria-pressed"], "true");
  assert.equal(chart.stage(99).attributes["aria-pressed"], "true");
  chart.stage(100).click();
  chart.byId("campaignLaunch").click();
  chart.render(100);
  assert.equal(chart.stage(100).attributes["aria-pressed"], "true");
  assert.equal(chart.byId("campaignLaunch").textContent, "Replay chapter");
  chart.byId("campaignLaunch").click();
  assert.deepEqual(chart.launches, [96, 96]);
});

test("briefing follows stage data, previews only future unlocks and explains chapter replays", () => {
  const chart = mountChart(0, {
    stageDetails: number => ({
      waveCount: number % 5 === 0 ? 4 : 2,
      unlocks: number === 2 ? ["Impact Liner"] : number === 6 ? ["Boots"] : []
    })
  });
  assert.equal(chart.byClass("campaign-portrait").hidden, true);
  assert.equal(chart.byClass("campaign-waves").textContent, "2 waves before the boss");
  assert.equal(chart.byClass("campaign-reward-label").textContent, "Next unlock · Stage 2");
  assert.equal(chart.byClass("campaign-rewards").children[0].textContent, "Impact Liner");
  chart.stage(2).click();
  assert.equal(chart.byClass("campaign-reward-label").textContent, "Unlock on clear");
  chart.render(2);
  chart.stage(2).click();
  assert.equal(chart.byClass("campaign-reward-label").textContent, "Earned");
  chart.stage(1).click();
  assert.equal(chart.byClass("campaign-reward-label").textContent, "Next unlock · Stage 6");
  chart.stage(5).click();
  assert.equal(chart.byClass("campaign-waves").textContent, "4 waves before the boss");
  assert.match(chart.byId("campaignLaunchHint").textContent, /One run from stage 1 to 5/);
  assert.equal(chart.byId("campaignLaunch").textContent, "Restart at stage 1");
  chart.chapter(20).click();
  chart.stage(100).click();
  assert.equal(chart.byClass("campaign-rewards").hidden, true);
  assert.equal(chart.byClass("campaign-milestone").hidden, false);
  assert.match(chart.byClass("campaign-milestone").textContent, /final boss/);
  chart.render(100);
  assert.equal(chart.byClass("campaign-milestone").textContent, "Expedition complete");
});

test("chart paints once per chapter selection while boss portraits update with each preview", () => {
  const skies = [], portraits = [];
  const chart = mountChart(4, { art: {
    chart(ctx, firstStage) { skies.push(firstStage); },
    boss(ctx, body, phase, stage) {
      assert.equal(phase, "CHASE");
      assert.ok(body.x >= 0 && body.y >= 0 && body.x + body.width <= ctx.canvas.width &&
        body.y + body.height <= ctx.canvas.height);
      portraits.push(stage);
    }
  } });
  assert.equal(chart.byClass("campaign-portrait").hidden, false);
  chart.stage(2).click();
  chart.chapter(20).click();
  chart.stage(100).click();
  assert.deepEqual(skies, [1, 96]);
  assert.deepEqual(portraits, [5, 2, 96, 100]);
});
