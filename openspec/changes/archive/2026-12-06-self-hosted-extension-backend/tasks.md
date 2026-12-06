# Tasks

## 1. Backend and local deployment

- [x] 1.1 Bootstrap the ASP.NET Core app under `backend/` and add a root Compose file with PostgreSQL and a named volume. Verify that `docker compose up --build` starts the stack and serves the app on the host loopback interface.
- [x] 1.2 Add the database schema for worlds, players, client registrations, and diagnostics. Verify that a clean stack initializes the schema and data survives container restart.
- [x] 1.3 Add extension registration and the command channel. Verify that repeat registrations update last-seen status and a known player ID preserves identity after a username change.

## 2. Chrome client

- [x] 2.1 Build the Chrome source into the unpacked package at `client/dist/chrome/` and add a backend URL option. Verify that it persists and that an unreachable backend yields a visible connection error.
- [x] 2.2 Detect game identity and coordinate tabs for the same player and world. Verify that two tabs on one world share a registration and execution owner, and that `pt119` and `us90` appear as separate online rows in one Chrome profile.
- [x] 2.3 Add the read-only status widget in the game margin and move actions to the toolbar popup. Verify that pausing affects the active player and world, the status updates across its tabs, and the Production border and shadow match in both full and compact layouts.
- [x] 2.4 Handle diagnostic acknowledgements and persist completed results in the extension for replay. Verify that reconnecting and receiving the same command ID returns the previous result without rerunning the diagnostic.

## 3. Operator dashboard

- [x] 3.1 Display client identity, version, connection status, last seen, and recent errors. Verify that a client remains listed after its online window expires.
- [x] 3.2 Add client-targeted diagnostic dispatch and history. Verify that the dashboard shows pending, acknowledged, completed, failed, and expired diagnostics with their available timestamps and outcome details.

## 4. End-to-end verification

- [x] 4.1 Run the Compose stack and connect the unpacked extension from a representative game page. Verify the player and world in the dashboard, send a harmless diagnostic, and verify that its result is still visible after restarting both containers.
