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

This is an independent, static interface recreation. It has no account database, authentication, billing, publishing, live feed or persistent project storage. Generation requires your own provider account and API key. Some settings change their display locally. Some links open external websites. Local reference file previews stay in the browser.

Availability varies across secondary pages, languages, devices and controls. Media may appear as a poster or be missing if the public source was unavailable. No rights to third-party branding, imagery, text, fonts or videos are granted with this preview. Obtain the necessary rights before publishing or distributing it.

## Image and video generation

Open **API key** on the homepage or in the image editor. Choose a provider, enter its key and model ID, then choose **Save for this tab**. The video editor uses YouArt. The model dropdown also links to these settings. Generate using a text prompt and the Generate button or Ctrl/Cmd + Enter.

- **YouArt** supports images and video. Use a [YouArt API key](https://youart.ai/api/quickstart) with `generations:read` and `generations:write`. The app submits a job, checks its status and previews supported files hosted by YouArt. Closing the progress window does not cancel a job. Use Resume in the same tab to check the result. If you lose the tab, check your provider history before submitting again.
- **OpenAI** supports the images generation endpoint with compatible models that return base64 images.
- **Custom API** supports OpenAI-compatible image endpoints. Enter a full HTTPS URL, a bearer token and an image model ID. The endpoint must permit browser CORS requests with Authorization and Content-Type headers and return `data[0].b64_json`. A browser worker sends your key directly to the selected endpoint. Only use a trusted provider.

Keys are stored separately in session storage. Use **Remove key** to clear the selected key. Avoid shared browsers. YouArt and OpenAI keys and prompts pass through this app's Cloudflare Pages Functions to the selected provider. Provider fees, supported model IDs, options and quotas depend on your account. Custom YouArt model IDs receive only a prompt unless this app maps additional parameters for them. The catalog includes static examples. Audio, media editing and other secondary tools are not connected to generation.

The Pages project builds `main` using `npm run build` and publishes `dist`. Local `npm run dev` serves static files only. Use Cloudflare Pages Functions for the YouArt and OpenAI routes. Automated provider tests use mock responses and do not incur generation charges.
