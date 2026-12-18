(() => {
  "use strict";

  function mount(container, { onBack, onLaunch }) {
    const document = container.ownerDocument;

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function button(className, text, action) {
      const node = element("button", className, text);
      node.type = "button";
      node.addEventListener("click", action);
      return node;
    }

    function decorativeMark(className, text) {
      const node = element("span", className, text);
      node.setAttribute("aria-hidden", "true");
      return node;
    }

    function addListNavigation(list, buttons) {
      list.addEventListener("keydown", (event) => {
        const items = buttons();
        const index = items.indexOf(event.target);
        if (index < 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

        let next;
        const columns = list === atlasList && window.getComputedStyle
          ? window.getComputedStyle(list).gridTemplateColumns.split(" ").length : 1;
        switch (event.key) {
          case "ArrowUp": next = Math.max(0, index - columns); break;
          case "ArrowDown": next = Math.min(items.length - 1, index + columns); break;
          case "ArrowLeft": next = Math.max(0, index - 1); break;
          case "ArrowRight": next = Math.min(items.length - 1, index + 1); break;
          case "Home": next = 0; break;
          case "End": next = items.length - 1; break;
          default: return;
        }
        event.preventDefault();
        if (next !== index) {
          items[next].click();
          items[next].focus();
        }
      });
    }

    const shell = element("div", "campaign-shell");
    const header = element("header", "campaign-header");
    const back = button("campaign-back", undefined, onBack);
    back.id = "campaignBack";
    back.append(decorativeMark("", "←"), element("span", "", "Hub"));
    const title = element("h1", "campaign-title", "Expedition");
    const progressLabel = element("span", "campaign-progress-label");
    const progress = element("progress", "campaign-progress-bar");
    progress.setAttribute("aria-label", "Campaign stages cleared");
    const progressPanel = element("div", "campaign-progress");
    progressPanel.append(progressLabel, progress);
    header.append(back, title, progressPanel);

    const instructions = element("p", "campaign-visually-hidden", "Use arrow keys to browse. Home and End jump to the first and last entries.");
    instructions.id = "campaignChartKeys";

    const board = element("div", "campaign-board");
    const sector = element("section", "campaign-sector");
    const sky = element("canvas", "campaign-sky");
    sky.width = 1136;
    sky.height = 480;
    sky.setAttribute("aria-hidden", "true");
    const sectorHeader = element("div", "campaign-sector-header");
    const sectorNumber = element("p", "campaign-label");
    const chapterTitle = element("h2", "campaign-chapter-title");
    const region = element("p", "campaign-region");
    const chapterStatus = element("span", "campaign-chapter-status");
    const sectorCopy = element("div", "campaign-sector-copy");
    sectorCopy.append(sectorNumber, chapterTitle, region);
    sectorHeader.append(sectorCopy, chapterStatus);
    const route = element("ol", "campaign-route");
    route.setAttribute("aria-label", "Stages in the selected chapter");
    route.setAttribute("aria-describedby", instructions.id);
    sector.append(sky, sectorHeader, route);

    const brief = element("section", "campaign-brief");
    brief.setAttribute("aria-label", "Stage briefing");
    const stageCopy = element("div", "campaign-stage-copy");
    stageCopy.setAttribute("aria-live", "polite");
    stageCopy.setAttribute("aria-atomic", "true");
    const stageLabel = element("p", "campaign-label");
    const stageTitle = element("h2", "campaign-stage-title");
    const encounter = element("div", "campaign-encounter");
    const portrait = element("canvas", "campaign-portrait");
    portrait.width = portrait.height = 200;
    portrait.setAttribute("aria-hidden", "true");
    const waves = element("p", "campaign-waves");
    const boss = element("p", "campaign-boss");
    const bossName = element("strong");
    boss.append(element("span", "", "Boss"), bossName);
    const enemyInfo = element("div", "campaign-enemy-info");
    enemyInfo.append(boss, waves);
    encounter.append(portrait, enemyInfo);
    const rewardInfo = element("div", "campaign-reward-info");
    const rewardLabel = element("span", "campaign-reward-label");
    const rewards = element("ul", "campaign-rewards");
    const milestone = element("p", "campaign-milestone");
    rewardInfo.append(rewardLabel, rewards, milestone);
    stageCopy.append(stageLabel, stageTitle, encounter, rewardInfo);

    const launchArea = element("div", "campaign-launch-area");
    const launchHint = element("p", "campaign-launch-hint");
    launchHint.id = "campaignLaunchHint";
    const launch = button("campaign-launch", "", () => {
      const chapter = chapters[chapterIndex];
      if (chapter && chapterState(chapter) !== "locked") onLaunch(chapter.stages[0].number);
    });
    launch.id = "campaignLaunch";
    launch.setAttribute("aria-describedby", launchHint.id);
    launchArea.append(launchHint, launch);
    brief.append(stageCopy, launchArea);
    board.append(sector, brief);

    const atlas = element("section", "campaign-atlas");
    const atlasHeader = element("div", "campaign-atlas-header");
    const atlasTitle = element("h2", "", "Chapter chart");
    atlasTitle.id = "campaignAtlasTitle";
    const legend = element("ul", "campaign-legend");
    const statusText = { cleared: "Cleared", active: "Open", locked: "Locked" };
    const statusMark = { cleared: "✓", active: "◆", locked: "" };
    for (const state of Object.keys(statusText)) {
      const item = element("li", "", statusText[state]);
      item.dataset.state = state;
      item.prepend(decorativeMark("campaign-state-mark", statusMark[state]));
      legend.append(item);
    }
    atlasHeader.append(atlasTitle, element("span", "campaign-key-tip", "Arrow keys to browse"), legend);
    const atlasList = element("ol", "campaign-atlas-list");
    atlasList.setAttribute("aria-labelledby", atlasTitle.id);
    atlasList.setAttribute("aria-describedby", instructions.id);
    atlas.append(atlasHeader, atlasList);

    shell.append(header, instructions, board, atlas);
    container.replaceChildren(shell);

    let chapters = [];
    let unlockStages = [];
    let cleared = 0;
    let chapterIndex = 0;
    let stageIndex = 0;
    let chapterButtons = [];
    let stageButtons = [];

    function chapterState(chapter) {
      const first = chapter.stages[0].number;
      const last = chapter.stages[chapter.stages.length - 1].number;
      if (cleared >= last) return "cleared";
      return cleared >= first - 1 ? "active" : "locked";
    }

    function stageState(number) {
      if (number <= cleared) return "cleared";
      return number === cleared + 1 ? "active" : "locked";
    }

    function updateSelection(buttons, selected) {
      buttons.forEach((node, index) => {
        const isSelected = index === selected;
        node.tabIndex = isSelected ? 0 : -1;
        node.setAttribute("aria-pressed", String(isSelected));
      });
    }

    function showStage(index) {
      stageIndex = index;
      updateSelection(stageButtons, stageIndex);

      const { stages } = chapters[chapterIndex];
      const stage = stages[stageIndex];
      const unlocks = stage.unlocks;
      const status = stageState(stage.number);
      const finale = stageIndex === stages.length - 1;
      const stateLabel = status === "active" ? "Next up" : statusText[status];
      stageLabel.textContent = `Stage ${stage.number}${finale ? " · Chapter finale" : ""} · ${stateLabel}`;
      stageTitle.textContent = stage.title;
      boss.hidden = !stage.boss;
      bossName.textContent = stage.boss || "";
      waves.hidden = !stage.waveCount;
      waves.textContent = stage.waveCount ? `${stage.waveCount} waves before the boss` : "";
      if (window.SectorLayout) waves.textContent += " · " + window.SectorLayout.name(stage.number).toUpperCase();
      portrait.hidden = true;
      if (stage.boss && window.ArenaArt?.boss) {
        const ctx = portrait.getContext?.("2d");
        if (ctx) {
          ctx.clearRect(0, 0, 200, 200);
          window.ArenaArt.boss(ctx, { x: 6, y: 6, width: 188, height: 188 }, "CHASE", stage.number);
          portrait.hidden = false;
        }
      }
      const next = unlockStages.find(item => item.number > Math.max(cleared, stage.number));
      const rewardStage = unlocks.length ? stage : next;
      rewardLabel.hidden = rewards.hidden = !rewardStage;
      milestone.hidden = Boolean(rewardStage);
      if (rewardStage) {
        rewardLabel.textContent = unlocks.length
          ? (status === "cleared" ? "Earned" : "Unlock on clear")
          : `Next unlock · Stage ${next.number}`;
        rewards.replaceChildren(...rewardStage.unlocks.map(unlock => element("li", "", unlock)));
      } else {
        milestone.textContent = stage.number === chapters.at(-1).stages.at(-1).number
          ? (status === "cleared" ? "Expedition complete" : "Defeat the final boss to complete the expedition.")
          : (finale ? `Opens chapter ${chapterIndex + 2}` : `Clear this stage to reach ${stages[stageIndex + 1].title}.`);
      }
    }

    function showChapter(index) {
      chapterIndex = index;
      updateSelection(chapterButtons, chapterIndex);

      const chapter = chapters[chapterIndex];
      const { stages } = chapter;
      const state = chapterState(chapter);
      const first = stages[0].number;
      const last = stages[stages.length - 1].number;

      if (window.ArenaArt?.chart) {
        const ctx = sky.getContext?.("2d");
        if (ctx) window.ArenaArt.chart(ctx, first);
      }
      sectorNumber.textContent = `Chapter ${chapterIndex + 1} of ${chapters.length} · Stages ${first}–${last}`;
      chapterTitle.textContent = chapter.name;
      region.textContent = chapter.region;
      chapterStatus.dataset.state = state;
      chapterStatus.textContent = statusText[state];

      const stops = stages.map((stage, stagePosition) => {
        const status = stageState(stage.number);
        const statusLabel = status === "active" ? "Next up" : statusText[status];
        const isFinale = stagePosition === stages.length - 1;
        const stop = element("li", "campaign-stop");
        const node = button("campaign-node", undefined, () => showStage(stagePosition));
        node.dataset.stage = stage.number;
        node.dataset.state = status;
        node.setAttribute("aria-label", `Stage ${stage.number}, ${stage.title}, ${statusLabel}${isFinale ? ", chapter finale" : ""}`);
        node.append(
          decorativeMark("campaign-star", String(stage.number)),
          decorativeMark("campaign-node-status", isFinale ? "Finale" : statusLabel)
        );
        stop.dataset.state = status;
        if (isFinale) stop.classList.add("campaign-finale");
        stop.append(node);
        return { stop, node };
      });
      stageButtons = stops.map(({ node }) => node);
      route.replaceChildren(...stops.map(({ stop }) => stop));

      launch.disabled = state === "locked";
      const retry = state === "active" && cleared >= first;
      launch.textContent = state === "cleared" ? "Replay chapter" : state === "locked" ? "Chapter locked"
        : retry ? "Restart at stage " + first : "Launch chapter";
      launchHint.textContent = state === "locked"
        ? `Clear stage ${first - 1} to open this chapter.`
        : `One run from stage ${first} to ${last}. You keep your unlocks.`;

      const nextStage = stages.findIndex(({ number }) => number === cleared + 1);
      showStage(state === "cleared" ? stages.length - 1 : Math.max(0, nextStage));
    }

    function render(model) {
      chapters = model.chapters;
      unlockStages = chapters.flatMap(chapter => chapter.stages).filter(stage => stage.unlocks.length);
      const lastChapter = chapters[chapters.length - 1];
      const total = lastChapter ? lastChapter.stages[lastChapter.stages.length - 1].number : 0;
      cleared = Math.min(total, Math.max(0, model.cleared));
      progress.max = total || 1;
      progress.value = cleared;
      progressLabel.textContent = `${cleared} / ${total} stages cleared`;
      board.hidden = atlas.hidden = chapters.length === 0;

      let highestOpen = 0;
      const cards = chapters.map((chapter, index) => {
        const state = chapterState(chapter);
        if (state !== "locked") highestOpen = index;
        const first = chapter.stages[0].number;
        const last = chapter.stages[chapter.stages.length - 1].number;
        const completed = chapter.stages.filter(({ number }) => number <= cleared).length;
        const item = element("li", "campaign-atlas-stop");
        const node = button("campaign-chapter-button", undefined, event => {
          showChapter(index);
          if (event?.detail && board.getBoundingClientRect?.().top < 0) {
            board.scrollIntoView?.({ block: "start" });
          }
        });
        node.dataset.chapter = index + 1;
        node.dataset.state = state;
        node.setAttribute("aria-label", `Chapter ${index + 1}, ${chapter.name}, stages ${first} through ${last}, ${statusText[state]}, ${completed} of ${chapter.stages.length} cleared`);
        const marker = element("span", "campaign-chapter-marker", String(index + 1).padStart(2, "0"));
        marker.append(decorativeMark("campaign-atlas-name", chapter.name));
        marker.append(decorativeMark("campaign-state-mark", statusMark[state]));
        const numbers = element("span", "campaign-stage-numbers");
        for (const stage of chapter.stages) {
          const number = element("span", "", String(stage.number));
          number.dataset.state = stageState(stage.number);
          numbers.append(number);
        }
        marker.setAttribute("aria-hidden", "true");
        numbers.setAttribute("aria-hidden", "true");
        node.append(marker, numbers);
        item.append(node);
        return { item, node };
      });
      chapterButtons = cards.map(({ node }) => node);
      atlasList.replaceChildren(...cards.map(({ item }) => item));
      if (chapters.length) showChapter(highestOpen);
    }

    addListNavigation(atlasList, () => chapterButtons);
    addListNavigation(route, () => stageButtons);
    return { render };
  }

  window.CampaignUI = { mount };
})();
