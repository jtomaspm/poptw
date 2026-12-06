// Chrome serializes this function into the game's page context.
export function readGameIdentity() {
  const match = location.hostname.match(/^([a-z]{2,3})([1-9][0-9]*)\.(?:tribalwars\.(?:com\.pt|com\.br|net|us|it|fr|sk)|divokekmeny\.cz|guerrastribales\.es|die-staemme\.de)$/);
  if (!match || location.pathname !== "/game.php")
    return null;

  const game = window.game_data;
  const username = typeof game?.player?.name === "string" ? game.player.name.trim() : "";
  if (!username || game.world !== match[1] + match[2])
    return null;

  const id = Number(game.player.id);
  return {
    market: match[1],
    worldCode: game.world,
    worldNumber: Number(match[2]),
    username,
    playerId: Number.isSafeInteger(id) && id > 0 ? id : null
  };
}

export function gameKey(identity) {
  const player = identity.playerId ? `id:${identity.playerId}` : `name:${identity.username.toUpperCase()}`;
  return `${identity.worldCode}:${player}`;
}
