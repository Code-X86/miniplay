# Mini Play

The static Mini Play website at [austin-code.com](https://austin-code.com/). Plain HTML, CSS
and JavaScript; no accounts, no API, no analytics. Games that are light enough
live here; the larger ones are loaded from the companion repository
[miniplay-heavy](https://code-x86.github.io/mini-play-heavy/).

## Publish on GitHub Pages

1. Push the contents of this folder to the `main` branch of
   [Code-X86/miniplay](https://github.com/Code-X86/miniplay).
2. Pages is already configured for this repository with the custom domain in
   `CNAME`.
3. The site is served at https://austin-code.com/.

The companion repository must exist at https://code-x86.github.io/mini-play-heavy/. If the account or the
repository name changes, edit `config.js` (one line) or rebuild with an updated
`HEAVY_URL` in `../build.js`.

## Local preview

From the `github` folder run `node serve.js` and open
http://127.0.0.1:8100/. The preview server also serves `/miniplay-heavy/`,
which the site uses automatically on localhost.

## Editing

The game list is generated. Edit `catalog.json` in the parent folder and run
`node build.js`. Games keep their own licences and credits; see
`credits.html` and each game folder.
