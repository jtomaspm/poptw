const pause = document.querySelector("#pause");
const error = document.querySelector("#error");
let tabId;
let state;

function render(next) {
  state = next;
  pause.disabled = !state.eligible;
  pause.textContent = state.paused ? "Resume" : "Pause";
  pause.title = state.eligible
    ? `${pause.textContent} on ${state.worldCode}`
    : "Open a signed-in Tribal Wars tab to use this action.";
}

function reportError() {
  error.textContent = "Could not reach poptw. Reopen this menu to try again.";
  error.hidden = false;
}

async function request(type, value) {
  const result = await chrome.runtime.sendMessage({ type, tabId, value });
  if (!result)
    throw new Error("Missing extension response.");
  render(result);
}

document.querySelector("#settings").addEventListener("click", async () => {
  await chrome.runtime.openOptionsPage();
  window.close();
});
pause.addEventListener("click", async () => {
  pause.disabled = true;
  error.hidden = true;
  try {
    await request("popup-pause", !state.paused);
  } catch {
    reportError();
    pause.disabled = false;
  }
});

async function initialize() {
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = active?.id;
  await request("popup-status");
}
void initialize().catch(reportError);
