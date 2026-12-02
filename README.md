# RokuWiZ

One local smart home panel for WiZ lighting and Roku. Docker Compose runs a Node gateway/WiZ controller and the original Python Roku backend. Both are accessed at one address, with a shared React, Radix and Tailwind interface guided by [BladeUI](https://github.com/scopeddlol/BladeUI).

## Start with Docker Compose

```sh
docker compose up -d --build
```

Open [http://localhost:3000](http://localhost:3000). On a phone, **Home** shows lighting and Roku apps/inputs/automations; **Remote** shows the remote buttons. Desktop shows both columns. Customize layout lets you show, hide, reorder and move modules between columns.

Open **Device settings** (the sliders icon in the header):

- **Your WiZ light:** enter its private IPv4 address and save. Defaults to `192.168.1.203`. The light card also has a settings shortcut.
- **Your TV:** enter the Roku IP or hostname, or scan a specific subnet such as `192.168.1`.
- **Appearance:** choose system, light or dark mode.

Saving a light address works while the bulb is offline and never changes power or color. Saved device addresses override initial environment variables.

Optional configuration:

```sh
cp .env.example .env
```

Edit `.env` before starting. `APP_PORT` changes the browser port. `WIZ_IP` and `TV_IP` seed device addresses until saved in the panel. Run Compose from this directory to keep using the same volumes. The `wiz-light` service and `wiz-settings` volume names are retained from the original app, so existing WiZ settings carry forward when using the same Compose project name.

```sh
docker compose logs -f
docker compose down
```

`wiz-settings` stores the light address. `roku-data` stores the Roku address and automations. Volumes survive rebuilds and `docker compose down`; `docker compose down -v` deletes them. Layout, hidden modules and theme are saved per browser.

## Controls preserved

**WiZ:** power, brightness (10–100%), white temperature (2200–6500 K), full RGB color, five color swatches, Unwind/Everyday/Focus presets, live state, retry, and editable persistent IP. The panel also exposes all 32 scene IDs supported by the original backend; availability varies by bulb. Move a slider or pick a custom color, then press its Apply button. Successful changes are read back from the bulb; failures show an error. State refreshes every eight seconds while not editing. Brightness preserves the current power state; white/color/preset/scene actions turn the light on, matching the original app.

**Roku:** the imported remote and its backend retain power, volume/mute, directional navigation, Home/Back/Options, playback/replay, text entry, installed apps and app search/icons, HDMI/AV/antenna inputs, live TV/tuner, now-playing state, keyboard shortcuts, SSDP/subnet discovery, editable IP/hostname, and editable multi-step automations (keypress, launch, delay, text). Layout customization and light/dark/system themes remain available. Hidden modules such as tuner and the shortcut reference can be enabled in Customize. Keyboard shortcuts pause when a field, button, link or settings panel has focus.

The original standalone WiZ page remains under `public/`, and its API contracts `/api/light` and `/api/settings` are retained. The combined Docker image serves the new panel. The original tests remain in the source; no tests or local builds were run during implementation.

## Prebuilt GHCR images

The private repository's [Publish Docker images workflow](https://github.com/scopeddlol/RokuWiZ/actions/workflows/docker.yml) builds and publishes:

- `ghcr.io/scopeddlol/rokuwiz:latest` — combined web panel, gateway and WiZ controller.
- `ghcr.io/scopeddlol/rokuwiz-roku:latest` — Roku backend.

Both images target `linux/amd64` and `linux/arm64`. Pushes to `main`, version tags such as `v1.0.0`, and manual workflow dispatch publish images. Main publishes `latest` and a commit tag; version tags also publish semantic version tags. The workflow uses `GITHUB_TOKEN` with `packages: write`; no extra publishing secret or test job is configured. The panel image's build compiles the frontend with TypeScript/Vite as part of producing the image.

After publication, authenticate to GHCR with an account/token that can read the private packages (`read:packages` for a classic PAT), then use the same Compose file:

```sh
docker login ghcr.io
docker compose pull
docker compose up -d --no-build
```

Set `IMAGE_TAG` in `.env` to deploy a particular published version. Keep the images private in GHCR package settings. The source label associates both packages with this repository.

## Network access

The default Compose configuration publishes only `127.0.0.1:3000`. For access from another device on your trusted LAN, add these settings to the `.env` file next to your Compose file. Keep any existing settings.

```dotenv
BIND_ADDRESS=0.0.0.0
ALLOWED_HOSTS=192.168.1.150
```

Replace `192.168.1.150` with the Docker host's LAN IP. If you also use a LAN hostname in your browser, add it to the comma-separated list, for example `192.168.1.150,smart-home.local`. Leave the scheme and port out of `ALLOWED_HOSTS`.

If the panel is already running, apply the settings by recreating the web container:

```sh
docker compose up -d --no-deps --no-build wiz-light
```

Open `http://192.168.1.150:3000` from your LAN, or use your configured `APP_PORT`. If the page returns HTTP 403 with “Use the local app address,” check that the address in the browser appears in `ALLOWED_HOSTS` and that you ran the command from the directory containing the Compose file and `.env`. If your Compose file already publishes `3000:3000` directly, you only need the `ALLOWED_HOSTS` setting. The panel has no login, so keep it on your trusted network.

The containers must reach the bulb over UDP 38899 and Roku over HTTP 8060. No incoming UDP port mappings are needed. Wi-Fi client isolation, VPNs or firewalls can block access. On macOS/Windows, allow Docker Desktop local-network access when prompted.

The default bridge network supports manually entered addresses and explicit Roku subnet scans. SSDP multicast usually requires host networking. On Linux, Compose 2.24.4+ can use the optional override:

```sh
docker compose -f compose.yaml -f compose.host.yaml up -d --build
```

This uses host networking for both services, keeps the Roku HTTP backend bound to loopback, and uses `ROKU_PORT` (default 8000) internally. The standard Compose file is the recommended macOS/Windows setup. Docker health checks monitor the services after you start them; they do not command either device.

## Source layout

- `server.mjs`: original WiZ UDP controller/settings persistence plus same-origin Roku API gateway and static asset serving.
- `vendor/roku/web`: combined UI, extending the imported Roku React components.
- `vendor/roku/backend`: imported Roku ECP, discovery, config and automation implementation; adds an optional HTTP bind address for host networking.
- `Dockerfile`, `Dockerfile.roku`, `compose.yaml`: primary deployment.
- `.github/workflows/docker.yml`: GHCR publishing.
- [UPSTREAM.md](UPSTREAM.md): source revision and attribution; upstream documentation remains in `vendor/roku/README.md`.

For local UI development, install packages in `vendor/roku/web` and run its Vite dev server. It proxies `/api` to the Node gateway on port 3000. Run Node with `ALLOWED_HOSTS=localhost,127.0.0.1`, and run the Python backend in a Linux environment (its discovery code imports Linux `fcntl`), or point `ROKU_URL` at a reachable backend. Compose is the primary supported workflow. `LEGACY_WIZ_UI=1 npm start` explicitly serves the original standalone WiZ page.
