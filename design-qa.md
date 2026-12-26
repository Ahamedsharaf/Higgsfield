# Higgsfield interface review

**Scope**  Public English-language interface snapshots and selected local interactions. The reference was [higgsfield.ai](https://higgsfield.ai/) as seen during capture. Context.dev provided the public site map and page data. The build runs in Chromium via the local HTTP server on port 4173.

| Check | Observed result |
| --- | --- |
| Desktop home, 1440 × 900 | Header, launch carousel, card sizing, promotional panel, typography, model shortcuts and start of the next section line up with the reference. The timer, hover state and moving frames vary. |
| Mobile home, 390 × 844 | The header, horizontal launch rail, full-width sale card, two-column grid and bottom navigation fit the viewport. |
| Desktop interactions | Opened the image menu, advanced the carousel, searched for Seedance, closed the search panel and scrolled to the gallery. |
| Editor | Entered a prompt, opened image model and aspect ratio menus, checked the video creation page and typed into the Soul preset. |
| Pricing | Switched to the monthly view and checked its plan cards. |
| Mobile tools | Checked video, audio and pricing views. A Genkai query retained the selected model at 390 px. |
| Route checks | 279 entries in the route map, including 12 query variants. The test requested 300 URLs, including alternate paths for the variants and nine mobile documents. It checked the response bodies, an unknown URL and an MP4 range request. |

## Evidence

[Reference desktop](qa/reference-desktop.jpg) · [Local desktop](qa/desktop.jpg) · [Local mobile](qa/mobile.jpg) · [Menu](qa/menu.jpg) · [Model selector](qa/model.jpg) · [Aspect ratio](qa/ratio.jpg) · [Video](qa/desktop_ai_video.jpg) · [Mobile model](qa/video2.jpg) · [Monthly pricing](qa/monthly.jpg)

## Limits of this review

The route test verifies delivery of every mapped document. Visual review covered the pages and states above. Other routes, breakpoints, specific frame timing and secondary controls may differ. The mobile video composer adapts the image composer with video settings. Several model links use the base editor with the selected name. Some third-party thumbnails were unavailable. Previews use silent clips or stills. The consent banner was omitted.

Private pages, other languages, continuously updated data, authentication, checkout, paid generation and the underlying model services are outside this build. The local interface directs some actions to the official site. A full visual or functional match across the service remains unverified.

**Scoped visual checks**  
final result: passed
