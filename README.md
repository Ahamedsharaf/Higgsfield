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

### Muse 2 sync and completed videos

Attach one audio file in reference mode to enable **Sync to original audio**. The editor matches the next supported duration (4–30 seconds), updates the estimate and adds timing guidance before submission. Use **Strong visual references** for continuity guidance. Both switches are optional prompt controls. Multiple audio clips are sent as references without choosing a master track. Unsupported combinations are checked before generation.

**Original audio · MOV** is built locally from ordinary non-fragmented MP4/MOV video. It copies encoded video samples and replaces the model soundtrack at 0:00. Standard mono/stereo 16-bit PCM WAV samples are copied directly. Other supported inputs are decoded locally to PCM. Browser support, file layout and duration can affect export. This does not change the generated lip movements. **Muse video** retains the provider audio. A pending job stores the uploaded audio URL in session storage so a same-tab reload can recover it while the URL is valid.

Uploads use up to three parallel requests with stable input ordering. Job checks pause after 15 minutes or repeated connection failures. Resume checks an existing job ID without another paid submission. A completed video's links are shown independently of preview loading.
