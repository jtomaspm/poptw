# operator-dashboard Specification

## Purpose

Give the operator of a self-hosted installation one place to inspect browser clients and verify that commands can make a round trip.

## Requirements

### Requirement: Serve the dashboard on a private deployment
The deployment SHALL use a private network boundary for the dashboard and extension API and SHALL support operation without a separate user account system.

#### Scenario: An operator uses the default local deployment
- **WHEN** the operator starts the default deployment
- **THEN** the dashboard and extension API are reachable on the host loopback interface

### Requirement: Inspect registered clients
The dashboard SHALL show each registered client's player, market, world, extension version, connection status, last-seen time, and recent errors when available.

#### Scenario: A previously connected client goes offline
- **WHEN** a client's last contact exceeds the configured online window
- **THEN** the dashboard retains its row and shows the client as offline with its last-seen time

#### Scenario: One browser registers in multiple worlds
- **WHEN** one browser registers on both `pt119` and `us90`
- **THEN** the dashboard shows a separate client row for each world

### Requirement: Dispatch and inspect a diagnostic
The dashboard SHALL let the operator send a diagnostic command to a selected client and show its status, timestamps, and result or failure reason.

#### Scenario: The extension returns a successful diagnostic
- **WHEN** the selected client acknowledges the command and reports success
- **THEN** the dashboard shows the command as completed with its result and timestamps

### Requirement: Preserve diagnostic history across restarts
The backend SHALL preserve registered clients and diagnostic history in persistent storage across application and database container restarts.

#### Scenario: The operator restarts the stack
- **WHEN** the operator restarts the application and database containers after a diagnostic completes
- **THEN** the dashboard still shows the registered client and the completed diagnostic
