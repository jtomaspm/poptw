import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gameKey, readGameIdentity } from "../chrome/identity.js";
import { normalizeBackend } from "../chrome/settings.js";

function inspectPage(url, gameData) {
  globalThis.location = new URL(url);
  globalThis.window = { game_data: gameData };
  try {
    return readGameIdentity();
  } finally {
    delete globalThis.location;
    delete globalThis.window;
  }
}

const overview = "https://pt119.tribalwars.com.pt/game.php?village=573&screen=overview";
const gameData = { world: "pt119", player: { name: "PopAndBoom", id: 501 } };

test("reads the signed-in player from the Portuguese world overview", () => {
  const identity = inspectPage(overview, gameData);
  assert.deepEqual(identity, {
    market: "pt", worldCode: "pt119", worldNumber: 119, username: "PopAndBoom", playerId: 501
  });
  assert.equal(gameKey(identity), gameKey({ ...identity, username: "Renamed" }));
});

test("registers US world 90 separately from the same player in Portugal", () => {
  const url = "https://us90.tribalwars.us/game.php?village=573&screen=overview";
  const usa = inspectPage(url, { ...gameData, world: "us90" });
  assert.deepEqual(usa, {
    market: "us", worldCode: "us90", worldNumber: 90, username: "PopAndBoom", playerId: 501
  });
  assert.notEqual(gameKey(usa), gameKey(inspectPage(overview, gameData)));

  const manifest = JSON.parse(readFileSync(new URL("../chrome/manifest.template.json", import.meta.url), "utf8"));
  assert.ok(manifest.content_scripts.some(entry =>
    entry.matches.includes("https://*.tribalwars.us/game.php*")));
  assert.ok(manifest.host_permissions.includes("https://*.tribalwars.us/*"));
});

test("rejects a mismatched world or a page without a signed-in player", () => {
  assert.equal(inspectPage(overview, { ...gameData, world: "pt120" }), null);
  assert.equal(inspectPage(overview, { world: "pt119" }), null);
  assert.equal(inspectPage("https://example.com/game.php", gameData), null);
});

test("keeps provisional username keys distinct from game player IDs", () => {
  const identity = inspectPage(overview, gameData);
  assert.notEqual(gameKey(identity), gameKey({ ...identity, playerId: null, username: "501" }));
});

test("accepts HTTPS origins and local HTTP while rejecting remote HTTP and embedded credentials", () => {
  assert.equal(normalizeBackend("http://127.0.0.1:8080/"), "http://127.0.0.1:8080");
  assert.equal(normalizeBackend("https://private.example"), "https://private.example");
  assert.throws(() => normalizeBackend("http://private.example"));
  assert.throws(() => normalizeBackend("https://user:pass@private.example"));
  assert.throws(() => normalizeBackend("https://private.example/dashboard"));
});
