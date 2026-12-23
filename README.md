# GoKu

One remote for your Govee lights and Roku TV, on your phone or computer. It runs at home with Docker Compose and talks to both directly over your own network. The name is Govee + Roku.

- **The room lights the app.** Every color on screen follows the lights that are on.
- **Made for the phone.** Install it to the home screen, control the TV from one screen, and hold a key to repeat it.
- **Opens at once.** An installed copy starts from the device, even before it reaches the server.

Phones and computers install apps only from an `https://` address (or `localhost`). On an iPhone, **Share → Add to Home Screen** also works over plain `http://`, but without the offline start.

## Start with Docker Compose

Turn on **LAN Control** for each light first: Govee Home app → the light → settings → LAN Control. The switch can take a few minutes to appear on a new light, and not every model has it.

```sh
docker compose up -d --build --remove-orphans
```

Open [http://localhost:3000](http://localhost:3000). On a Mac you can double-click `Start GoKu.command` instead.

On Linux, use host networking so that lights and TVs are found automatically (Compose 2.24.4 or newer):

```sh
docker compose -f compose.yaml -f compose.host.yaml up -d --build --remove-orphans
```

GoKu looks for lights when it first starts. You can scan again, or add a light by its IP address, in the settings. Reserving a fixed address for each light in your router is the most reliable setup, although GoKu also searches for a light that has moved to a new address.

Optional configuration:

```sh
cp .env.example .env
```

`APP_PORT` changes the browser port. `TV_IP` and `GOVEE_IPS` (comma-separated) fill in devices on the first start; anything saved in the app takes precedence.

### Upgrading from RokuWiZ

Run the start command above from the same folder. `--remove-orphans` removes the old `wiz-light` container, which would otherwise keep port 3000. Your saved TV and automations stay in the `roku-data` volume. The old `wiz-settings` volume only holds the WiZ bulb's address and is no longer used.

Compose names volumes after the folder. If you rename the folder, add `COMPOSE_PROJECT_NAME=rokuwiz` to `.env` (or whatever the old folder was called, in lowercase) to keep using the same volumes.

### Data

`goku-data` stores the lights. `roku-data` stores the Roku address and automations. Both survive rebuilds and `docker compose down`; `docker compose down -v` deletes them. Layout, hidden modules and theme are saved per browser.

## What it controls

**Govee:** power, brightness (1–100%), any color and white temperature (2000–9000 K), for one light or all of them. Commands go straight to each light over your network, with no account, API key or cloud. The light is read back after each change, and a change that got lost is sent again. Govee's local protocol has no scenes, music modes or per-segment colors, so those stay in the Govee Home app.

**Roku:** power, volume, navigation, playback, text entry, installed apps with search and icons, inputs, live TV, now playing, keyboard shortcuts, discovery, and automations with several steps.

## Lights API

Every route takes and returns JSON. Errors look like `{ "error": "What went wrong" }`.

| Route | Body | Returns |
| --- | --- | --- |
| `GET /api/lights` | | `{ lights, scanning }` |
| `POST /api/lights/:id` | any of `on`, `brightness`, `color: { r, g, b }`, `temp` | the light |
| `POST /api/lights/all` | same | `{ lights }` |
| `POST /api/lights/scan` | optional `subnet`, such as `"192.168.1"` | `{ lights }` |
| `POST /api/lights/add` | `ip` | the light |
| `POST /api/lights/:id/rename` | `name` | the light |
| `POST /api/lights/:id/forget` | | `{ ok: true }` |

A light has `id`, `name`, `model`, `ip`, `online`, `on`, `brightness`, `color` (null in white mode) and `temp` (null in color mode). For example, from Shortcuts, cron or Home Assistant:

```sh
curl -X POST http://localhost:3000/api/lights/all -d '{"on":true,"temp":2700,"brightness":40}'
```

## Network access

By default only this computer can open GoKu. To use it from your phone, set this in `.env` and run the start command again:

```dotenv
BIND_ADDRESS=0.0.0.0
```

Then open `http://192.168.1.10:3000`, with your computer's own address. To open it by name instead, list the name: `ALLOWED_HOSTS=goku.home`. GoKu has no login, so keep it on your trusted network.

Installing GoKu as an app on a phone needs HTTPS. Put a reverse proxy with a certificate in front of it and add its name to `ALLOWED_HOSTS`.

| Traffic | Port |
| --- | --- |
| GoKu to lights, scanning | UDP 4001 |
| Lights to GoKu, replies | UDP 4002 |
| GoKu to lights, commands | UDP 4003 |
| GoKu to Roku | TCP 8060 |

**Lights not found or not answering?**

- Check that LAN Control is on and that the light is on the same network. Guest networks, client isolation and VPNs block this traffic.
- Allow incoming UDP 4002 in your computer's firewall. On macOS and Windows, also allow Docker Desktop to use the local network.
- Port 4002 is fixed by Govee, so only one program per computer can use it. Stop other local Govee integrations, such as Homebridge or Home Assistant.
- Without host networking, multicast can't leave Docker. GoKu then asks every address on the networks it knows from your TV, your lights or the address in your browser. If it guesses wrong, scan a subnet such as `192.168.1` or add the light's address.

## Prebuilt images

The [Publish Docker images workflow](https://github.com/scopeddlol/RokuWiZ/actions/workflows/docker.yml) publishes `ghcr.io/scopeddlol/rokuwiz` (web app and light control) and `ghcr.io/scopeddlol/rokuwiz-roku` (Roku service) for `linux/amd64` and `linux/arm64`. Pushes to `main` publish `latest`; version tags such as `v1.0.0` also publish version tags.

```sh
docker login ghcr.io
docker compose pull
docker compose up -d --no-build --remove-orphans
```

Set `IMAGE_TAG` in `.env` to use a particular version. For private packages, log in with a token that has `read:packages`.

## Source layout

- `govee.mjs`: the Govee LAN protocol.
- `lights.mjs`: saved lights and their state.
- `server.mjs`: web server, lights API and gateway to the Roku service.
- `vendor/roku/web`: the interface.
- `vendor/roku/backend`: Roku control, discovery and automations.
- [UPSTREAM.md](UPSTREAM.md): where the Roku code came from.

Run the server tests with `npm test`. They use simulated Govee lights on loopback addresses, so they need Linux and a free UDP port 4002.

For interface development, run the Vite dev server in `vendor/roku/web`. It forwards `/api` to `npm start` on port 3000.
