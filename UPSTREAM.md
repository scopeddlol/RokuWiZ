# Upstream source

The Roku source in `vendor/roku` was imported from https://github.com/scopeddlol/dockerized-roku-remote at commit `d089dab9487a4e02479fbc22284de1501fd27b09`.

Its Python backend, remote modules, settings, automations, discovery, assets, and documentation are retained. Local changes extend its web interface with Govee lighting, shared branding, accessibility adjustments, and a same-origin gateway. The root Compose files replace the upstream deployment configuration for this combined app.

The upstream repository provides no top-level license file at this revision. Preserve its provenance and existing source notices; this import does not grant additional redistribution rights. Brand assets retain the attributions in the upstream README and Settings → About.

UI integration follows the BladeUI reference (https://github.com/scopeddlol/BladeUI): preserve the existing React/Radix/Tailwind system, reuse its controls and theme tokens, and retain device behavior. No BladeUI audit content or private inventory is included.
