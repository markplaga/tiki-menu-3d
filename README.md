# Tiki menu in 3D

Point a phone at either side of the menu and 3D drinks and snacks stand up on the paper. The drinks slosh over the rim, run down the glass and leave puddles, and glitter plays over the headings.

**Live site:** https://markplaga.github.io/tiki-menu-3d/ (once GitHub Pages is on)

## Try it

- **Camera:** open the site in Safari or Chrome, tap **Use my camera** and point it at the menu.
- **No menu handy:** the page opens on two photos of it. Drag to look around, pinch to zoom, tap a drink to knock it.
- **Share:** shows a QR code that opens the site on someone else's phone. The code holds the GitHub Pages address, so remake it in `index.html` if the site moves.
- **Your own picture:** **My photo or video** finds the menu in a file from your phone.

Camera pictures are processed on the device and never sent anywhere.

## How it works

Plain files with no build step. Any https host can serve this folder as it is.

- `tracker.js` finds the page and follows it, in `worker.js` where the browser allows.
- `scene.js`, `models.js` and `shaders.js` draw the drinks, spills and sparkles with three.js 0.170 (in `vendor/`, MIT licence).
- `LAYOUT` at the top of `scene.js` says what stands where, in pixels of the straightened 1700 x 1100 menu.
- `menu-data.js` holds the grey menu pictures and trained features used for recognition. `photos.js` holds the two demo photos. The training scripts aren't included.

A personal experiment, not affiliated with the bar. The 3D models are original.
