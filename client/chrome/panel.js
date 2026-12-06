import { panelPlacement } from "./panel-layout.js";

const panel = document.createElement("section");
panel.id = "poptw-panel";
panel.className = "vis widget";
panel.setAttribute("aria-label", "poptw");

const heading = document.createElement("h4");
heading.className = "head";
heading.textContent = "poptw";

const details = document.createElement("div");
details.className = "widget_content";
const table = document.createElement("table");
const status = table.createTBody().insertRow().insertCell();
status.setAttribute("role", "status");
details.append(table);
panel.append(heading, details);

let frame;
const resizeObserver = new ResizeObserver(position);

function position() {
  if (!frame)
    return;

  const placement = panelPlacement(document.documentElement.clientWidth, frame.getBoundingClientRect());
  panel.dataset.mode = placement.mode;
  panel.dataset.side = placement.side;
  panel.hidden = placement.mode === "hidden";
  details.hidden = placement.mode !== "full";
  panel.style.setProperty("--poptw-width", `${placement.width}px`);
  panel.style.setProperty("--poptw-offset", `${placement.offset}px`);
}

function setStatus(message) {
  status.textContent = message;
  heading.title = message;
  panel.setAttribute("aria-label", `poptw · ${message}`);
}

function show(state) {
  const gameFrame = state?.eligible && document.querySelector("#main_layout");
  if (!gameFrame) {
    panel.remove();
    resizeObserver.disconnect();
    frame = undefined;
    return;
  }
  if (gameFrame !== frame) {
    resizeObserver.disconnect();
    frame = gameFrame;
    resizeObserver.observe(frame);
  }
  if (!panel.isConnected)
    document.body.append(panel);
  position();

  setStatus(state.paused
    ? `Paused · ${state.message}`
    : state.activity ? `${state.message} · ${state.activity}` : state.message);
}

async function reportPresence() {
  try {
    show(await chrome.runtime.sendMessage({ type: "presence" }));
  } catch {
    setStatus("Extension is unavailable. Reload this game tab.");
  }
}

window.addEventListener("resize", position);
chrome.runtime.onMessage.addListener(message => {
  if (message.type === "status")
    show(message.state);
});

void reportPresence();
setInterval(() => void reportPresence(), 12_000);
