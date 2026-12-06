# Design

## Context

The extension operates alongside an existing signed-in Tribal Wars tab. The operator owns the backend and its database. See [the proposal](proposal.md) for the scope of the initial diagnostic milestone.

## Goals / Non-Goals

The milestone covers player registration, client presence, and a single end-to-end diagnostic that uses the same delivery and reporting path as future commands. Its diagnostic reports basic client status and has no in-game side effects.

## Decisions

### Project layout and deployment

Keep Node.js tooling in `client/` and Chrome source in `client/chrome/`. The build emits the manifest and bundled scripts into `client/dist/chrome/`, which Chrome loads unpacked. Keep the ASP.NET Core application in `backend/`. It serves the dashboard and extension API on a port bound to the host loopback interface by default. PostgreSQL uses the internal Compose network and a named volume. Run the stack from the repository root with `docker compose up --build`.

The loopback default suits a browser and backend on the same host. For access from another machine, expose the application through a private HTTPS endpoint that supports WebSockets. The private network boundary controls access to the dashboard and the extension API. The extension setup requires only the backend URL and Chrome's permission for that origin. PostgreSQL credentials are configured separately in Compose.

### Game identity and tab ownership

Store the market, full world code, and world number together. Scope player IDs to the market and world. Use the username within the same world as a provisional key when the game ID is unavailable. Promote the provisional record on an unambiguous match when a game ID becomes available. Store the username as a display value on records with a known ID. Keep installation identity separate from player identity so a browser can report several worlds.

The extension reads identity from supported game pages, including Portugal and the US. Its background worker selects one eligible tab per player and world. Tabs for that player and world share a registration and pause state. Tabs on different worlds, such as `pt119` and `us90`, get separate registrations even when the usernames match. The worker refreshes registration on login, world or player changes, and reconnection. Game credentials and cookies stay in Chrome.

### Command delivery and reporting

The extension opens a SignalR WebSocket to the configured backend. The backend stores a diagnostic against the selected client and assigns a command ID before notifying Chrome that work is available. The client retrieves pending work when it syncs, acknowledges receipt, and reports the result or error under the same ID. The diagnostic reports browser readiness for the selected world and leaves game state intact.

Store the command lifecycle and timestamps in PostgreSQL so reconnects and restarts can recover pending work. Persist completed diagnostic IDs and results in the extension for replay on redelivery. A paused or offline client stays visible and leaves its diagnostic pending until it can receive work or the diagnostic expires. Record the last contact time in PostgreSQL and use a configurable heartbeat window to derive online status.

### Dashboard and game panel

The dashboard renders stored client and diagnostic data. Refresh it to see the latest results. The read-only status widget sits outside the main game frame and uses the Production widget’s heading style, border, and shadow. It uses the right margin when there is room, can move left to fit, and collapses to a badge or hides as space runs out. The Chrome toolbar popup offers Pause or Resume for the active world and opens Settings for the backend URL.

## Risks / Trade-offs

- **A worker or connection can restart** → Reconnect and re-register when the extension wakes. Use durable command IDs and last-seen timestamps to recover and display state.
- **Username-only identity can change** → Prefer the game player ID when available and require an unambiguous match before merging a provisional player.
- **The game may change its markup** → Keep identity detection in the Chrome client and verify it against a representative fixture and the live world overview in read-only mode.

## Migration Plan

Initialize the PostgreSQL schema on the first startup and wait for the database to be ready before serving requests. Set the backend URL in the extension options, then send a diagnostic from the dashboard. Stop the Compose services to roll back the deployment while retaining its volume.
