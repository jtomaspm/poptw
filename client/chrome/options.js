import { normalizeBackend } from "./settings.js";

const backend = document.querySelector("#backend");
const status = document.querySelector("#status");
const button = document.querySelector("button");
loadSettings().catch(() => { status.textContent = "Could not read the saved configuration."; });

async function loadSettings() {
  const settings = await chrome.storage.local.get("backend");
  backend.value = settings.backend ?? "http://127.0.0.1:8080";
}

document.querySelector("form").addEventListener("submit", async event => {
  event.preventDefault();
  button.disabled = true;
  try {
    const origin = normalizeBackend(backend.value);
    const permitted = await chrome.permissions.request({ origins: [`${origin}/*`] });
    if (!permitted)
      throw new Error("Browser permission is needed for this backend.");
    await chrome.storage.local.set({ backend: origin });
    const check = await chrome.runtime.sendMessage({ type: "check" });
    status.textContent = check.message;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
