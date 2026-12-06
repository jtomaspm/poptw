# extension-connection Specification

## Purpose

Connect a signed-in Tribal Wars browser session to the operator's self-hosted service and report its availability and diagnostic results.

## Requirements

### Requirement: Connect to a configured backend
The extension SHALL allow the operator to connect to the private backend with only its URL and the browser's permission for that origin.

#### Scenario: Connect with a backend URL
- **WHEN** the operator saves a reachable backend URL and grants browser access
- **THEN** the extension connects using the saved URL

#### Scenario: An unreachable backend is configured
- **WHEN** the extension checks an unreachable backend URL
- **THEN** it displays a connection error

### Requirement: Register the active game identity
The extension SHALL report the signed-in player's game market, world code and number, and username. It SHALL include the game player ID when available. The backend SHALL preserve the player record across a username change when the world and player ID match.

#### Scenario: The extension sees the signed-in Portuguese world
- **WHEN** the extension connects from a signed-in `PopAndBoom` tab on `pt119`
- **THEN** it reports market `pt`, world code `pt119`, world number `119`, and username `PopAndBoom`

#### Scenario: The game player changes username
- **WHEN** the backend receives a new username for the same world and game player ID
- **THEN** it updates the username on the existing player record

#### Scenario: Tabs are open on Portuguese and US worlds
- **WHEN** one Chrome profile connects from signed-in `pt119` and `us90` tabs
- **THEN** the backend records each world separately, even if both tabs have the same username

### Requirement: Show client status in the game
The extension SHALL display connection status and current activity in a read-only, game-styled widget in the side margin. The Chrome toolbar popup SHALL provide access to Settings and Pause or Resume for the player and world in the active game tab.

#### Scenario: The player pauses execution
- **WHEN** the player pauses execution from the Chrome toolbar popup
- **THEN** the client starts no new commands for that player and world until resumed, and the visible widget shows the paused state across its tabs

#### Scenario: The game has narrow margins
- **WHEN** the viewport cannot fit the full widget beside the game frame
- **THEN** the extension shows a compact status badge where space permits or hides the widget, leaving the game layout intact and the toolbar actions available

#### Scenario: The popup opens outside a signed-in game tab
- **WHEN** the operator opens the popup without an active signed-in game tab
- **THEN** Settings is available and the pause control is disabled

### Requirement: Return a diagnostic command result
The extension SHALL acknowledge receipt of a targeted diagnostic command and report its outcome. The diagnostic SHALL leave game state intact and run at most once per command ID for the targeted client.

#### Scenario: The client reconnects after completing a diagnostic
- **WHEN** the same command ID is delivered again to the targeted client after reconnecting
- **THEN** the client reports the prior result without running the diagnostic again
