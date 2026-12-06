# Proposal

## Why

A self-hosted Tribal Wars extension needs a way to identify connected players, receive commands, and report what happened. An operator dashboard and a diagnostic round trip make the connection observable before game-specific commands are added.

## What Changes

- Identify each connected player by Tribal Wars market, world, and username, using the game player ID when available. Connect the extension to the operator's private backend with only its URL.
- Add a compact, game-styled side widget for connection status and current activity. Put pause and settings in the Chrome toolbar popup.
- Add a private ASP.NET Core dashboard showing connected and previously seen game clients, command outcomes, and recent errors.
- Send a harmless diagnostic command to a selected client and retain the result in PostgreSQL.
- Provide a root Docker Compose file to start the backend and PostgreSQL with persistent storage.

## Capabilities

### New Capabilities

- `extension-connection` covers URL-only setup, separate player and world registrations, the toolbar and side widget, and diagnostic command delivery.
- `operator-dashboard` covers private client inspection, diagnostic dispatch, and durable result history.

### Modified Capabilities

## Impact

- `client/` contains Node.js tooling. It builds the extension from `client/chrome/` into `client/dist/chrome/` for unpacked loading.
- `backend/` contains the ASP.NET Core API and dashboard.
- Root `compose.yaml` runs the application and its PostgreSQL database.
