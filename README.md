# onduty-site

Public pages for OnDuty, an on-call alarm for iPhone: the landing page, the support page
(App Store Connect support URL), the privacy policy (App Store Connect privacy policy URL) and
the API reference for sending alarms from scripts, CI and monitoring tools. Plain HTML, CSS and
JavaScript with no build step, no framework and no external requests; served by GitHub Pages
from the `main` branch root.

- `index.html` with `assets/onduty.css` and `assets/onduty.js`: the landing, with the app's
  screens rebuilt in HTML at their real size (a live ringing screen with a working slide to stop,
  and four chapters beside one phone).
- `support.html`, `privacy.html`, `api.html` with `style.css`: the text pages.
- `img/og.png`: the link preview, 1200 x 630.

The heading font is Inter Display Black, self-hosted under the SIL Open Font License
(`fonts/OFL.txt`).
