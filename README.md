# poptw

poptw connects signed-in Tribal Wars tabs to a self-hosted dashboard. Enter the backend URL in Chrome to connect. The dashboard can send a diagnostic that reports browser readiness and leaves game state intact.

## Start the backend

On first setup, create a root `.env` file for the PostgreSQL password and start Docker Compose:

```sh
umask 077
printf 'POPTW_DB_PASSWORD=%s\n' "$(openssl rand -hex 24)" > .env
docker compose up --build -d
```

Open the dashboard at <http://127.0.0.1:8080/>. Compose binds the dashboard and API to the host loopback interface and stores PostgreSQL data in a named volume. Set `POPTW_PORT` in `.env` to choose another host port. Use `docker compose down` to stop the stack and retain the data.

For remote clients, put the backend behind a private HTTPS endpoint that supports WebSockets and add its hostname to `POPTW_ALLOWED_HOSTS` in `.env`. Keep both the dashboard and the extension API on the private network.

## Build and load the extension

```sh
cd client
npm ci
npm run build
```

1. In Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the built folder, **`<repository>/client/dist/chrome/`**. This folder contains the generated `manifest.json`.
2. Click the poptw toolbar icon and choose **Settings**. Enter the backend origin, then choose **Save and check connection** and grant access to that origin.
3. Open or reload a signed-in Tribal Wars game tab. The read-only side widget shows connection and activity and may collapse or hide on narrow windows. Use the poptw toolbar menu to pause or resume the active world.
4. Refresh the dashboard to see the client. Choose **Send diagnostic** and refresh again to see the result.

Tabs for the same player and world share one dashboard row and pause state. Different worlds, such as `pt119` and `us90`, appear on separate rows.

## If a client is missing

- Check the backend URL in **Settings**. It defaults to `http://127.0.0.1:8080`. Use the value of `POPTW_PORT` if you changed the host port.
- In `chrome://extensions`, verify that **poptw** was loaded from `client/dist/chrome/`. If it was loaded from `client/chrome/`, replace that entry with the built extension.
- After rebuilding, click **Reload** on the extension card, grant any requested game-site access, refresh the signed-in game tab, and refresh the dashboard.

The Node project lives in `client/`, the Chrome source in `client/chrome/`, and the ASP.NET Core app in `backend/`.
