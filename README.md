# Higgsfield interface preview

This project recreates public views from [higgsfield.ai](https://higgsfield.ai/) for local design review. It includes static HTML, styles, fonts, images, selected silent video clips, and a local JavaScript interaction layer. Prices, promotions and community content are snapshots.

## Run locally

Use Node.js 22 or newer. In this folder, run `npm run dev` and visit [localhost:3000](http://localhost:3000). The server requires no package installation. To use a different port, run `npm run dev -- --port 4173`. For a loopback-only server, add `--host 127.0.0.1` after the port.

Open the homepage, hover over the Image or Video menu, press Ctrl+K or Cmd+K to search, or try the launch carousel. Visit `/ai/image` and `/ai/video` to test prompt entry and selected controls. Open `/pricing` to switch between annual and monthly plans.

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

This is an independent, static interface recreation. It has no account database, authentication, billing, video generation, publishing, live feed or persistent project storage. Image generation requires your own OpenAI API key and a deployed Pages Function. Some settings change their display locally. Some links open external websites. Local reference file previews stay in the browser.

Availability varies across secondary pages, languages, devices and controls. Media may appear as a poster or be missing if the public source was unavailable. No rights to third-party branding, imagery, text, fonts or videos are granted with this preview. Obtain the necessary rights before publishing or distributing it.

## API key and image generation

Open **API key** in the header and enter an OpenAI API key plus an accessible image model ID. The key remains in the current browser tab's session storage. When you generate an image, the browser sends the key and prompt to this site's same-origin Pages Function, which forwards them to OpenAI over HTTPS. The provider may charge for requests. The key is removed when the browser tab closes and can be removed earlier in API settings. Avoid using the feature on shared or untrusted devices.

The image endpoint accepts text prompts. Model availability depends on the OpenAI account. Other providers, video, audio and editing require separate integrations. Model and feature names shown elsewhere on the interface are snapshots and do not imply provider availability. Image generation has been tested using a mocked provider response, not a paid live request.

Pages Functions require Git-connected Cloudflare Pages builds. Static preview using `npm run dev` cannot run the API endpoint.
