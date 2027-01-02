# Higgsfield interface preview

This project recreates public views from [higgsfield.ai](https://higgsfield.ai/) for local design review. It includes static HTML, styles, fonts, images, selected silent video clips, and a local JavaScript interaction layer. Prices, promotions and community content are snapshots.

## Run locally

Use Node.js 22 or newer. In this folder, run `npm run dev` and visit [localhost:3000](http://localhost:3000). The server requires no package installation. To use a different port, run `npm run dev -- --port 4173`. For a loopback-only server, add `--host 127.0.0.1` after the port.

Open the homepage, hover over the Image or Video menu, press Ctrl+K or Cmd+K to search, or try the launch carousel. Visit `/ai/image` and `/ai/video` to test prompt entry and selected controls.

## Project files

- `public/routes.json` maps the included public routes and query variants to local documents.
- `public/ui.js` handles menus, search, carousels, previews, editor controls, local file selection and service handoffs.
- `public/viewport.js` selects compact views for supported pages. Other pages use responsive styles.
- `public/media/` holds the local assets.
- `server.mjs` serves extensionless routes and supports video byte ranges.
- `test.mjs` checks all mapped and mobile documents against a temporary server on port 4181. Set TEST_PORT to change it.

## Checks and Cloudflare

Run `npm test` to exercise local routes. Run `npm run build` to check page structure, file sizes and local media references, and write static files to `dist/`. Use an empty output folder when removing routes between builds.

For the Cloudflare static asset dry run, install the pinned development tools with `npm ci` and run `npm run check:cloudflare`. This command creates a local preview of the deployment package. It does not publish the site, bind a domain or change traffic.

## Boundaries

This is an independent, static interface recreation. It has no account database, authentication, billing, publishing, live feed or persistent project storage. Generation requires your own provider account and API key. Some settings change their display locally. Some links open external websites. Original reference files stay local until the user explicitly uploads or generates. Completed uploads are reused in the current tab for the same API key; cross-session URL lifetime is not guaranteed.

Availability varies across secondary pages, languages, devices and controls. Media may appear as a poster or be missing if the public source was unavailable. No rights to third-party branding, imagery, text, fonts or videos are granted with this preview. Obtain the necessary rights before publishing or distributing it.

## Connect a provider

Open **API key** in the header or **API settings** in the model selector. Choose a provider, paste your key and save after model retrieval. The app lists returned IDs and groups them by the model metadata and name. Use **Full catalog** to inspect entries that cannot be classified. Use **Refresh** after changing provider access. Manual ID editing is optional.

- [YouArt](https://youart.ai/api/docs) provides image and video generation. Give the key `models:read`, `generations:read` and `generations:write`. The app reads the selected model's parameter schema and uses documented defaults for familiar model families. Uploaded files are only sent after confirmation. A reference appears as `@Image1`, `@Video1` or `@Audio1`. Type `@` to reuse an attachment. Check model compatibility, reference order and file limits before generating.
- OpenAI provides image generation, text-to-speech and asynchronous video where the account exposes compatible models. For audio, open `/audio`, select a speech model and set voice and speed in Advanced settings.
- **Custom API** uses an OpenAI-compatible HTTPS base URL, such as `https://example.com/v1`. A browser worker sends credentials directly to the chosen provider. It must allow browser CORS including the Authorization header. Supported routes include `GET /models`, `POST /images/generations` returning base64 image data, `POST /audio/speech` returning audio bytes and `POST /videos` with multipart fields followed by status and content at `/videos/{id}` and `/videos/{id}/content`. Provider-specific protocols require their own adapters.

Each tool remembers its provider in the current tab. **Remember API key on this device** stores the connected key in this browser until removed; uncheck it for a tab-only connection. Only use this option on trusted devices, since browser scripts on this origin can read saved keys. **Remove key** clears both storage locations. Generated video and audio cards include download controls, with retries and direct provider links if a preview cannot be fetched. The site's Cloudflare Pages Functions forward OpenAI and YouArt requests. Provider rates and account permissions apply, including for reference uploads and retries. Video and YouArt audio editors use provider model schemas and API USD pricing. Live model rates are preferred; published rates are a fallback estimate. The provider reports the settled charge. Video jobs can be resumed in the same tab. Check provider history before resubmitting a job if you lose the tab. Use Download in the result preview to keep your media.

The Pages project builds `main` with `npm run build` and publishes `dist`. Local `npm run dev` serves static files only. Use Cloudflare Pages Functions for the YouArt and OpenAI routes. YouArt audio supports the four documented model endpoints, including Seed Audio reference-based modes. Unavailable specialized controls remain disabled instead of inventing support.

### Image and video references

Image and Video send originals in stable, numeric reference order. Strong visual guidance is applied automatically. A model can still reinterpret the inputs. Image models exposing high input fidelity receive that option. Seedance 2.5 and 2.6 links open Omni Reference. Selecting audio in Frames mode moves compatible inputs to Omni. Muse References, Edit and Extend select different YouArt models with different input limits.

With one voice recording, Match speech timing fits the next supported duration and asks the model to follow the voice and pauses. Disable it for ambience. Multiple clips remain sound references. For 2–20 seconds of speech and at most one image, the LTX 2.5 shortcut offers audio-driven generation. Check the new rate before generating. LTX uses the audio length and a first frame, with Fast selected for clips over ten seconds.

The preview and Model video download play one provider file. For ordinary MP4/MOV files up to 160 MB the editor compares the two audio envelopes locally. It applies a constant offset to the original-voice MOV only when an unambiguous match holds across both halves. This checks audio timing, not mouth motion. When inconclusive, Voice swap is an explicitly unverified replacement at zero. Neither download modifies the encoded video frames. Some containers and codecs cannot be decoded or remuxed locally.

**Correct lip sync** optionally sends the generated YouArt video and original recording URLs to [Sync 3](https://sync.so/docs/models/sync-3) for a separate, paid mouth animation pass. The key is supplied per job, forwarded only to Sync and never stored. Use authorized voices and footage. The remap setting fits the picture to the whole recording. The original remains available. Retry uses the same idempotency key. After acceptance, Resume checks the same job. Keep the tab open until the corrected MP4 is saved. Expired source links require fresh uploads.

Uploads use up to three parallel requests with stable input ordering. Job checks pause after 15 minutes or repeated connection failures. Resume checks an existing job ID without another paid submission. A completed video's links are shown independently of preview loading.
