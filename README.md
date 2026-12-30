# Macro tracker

A food, macro and workout log that keeps everything on your device. No account, no server, no analytics, no network requests after the first load.

## Use it

It is a static web app (plain HTML, CSS and JavaScript, no build step, no dependencies).

- **Try it locally:** open `index.html` in a browser. Everything works except offline install.
- **Install it on a phone or computer:** put these files on any static host (GitHub Pages, Netlify, Cloudflare Pages, or your own server), open the address once, then use "Add to Home Screen" (iOS Safari, Android Chrome) or "Install" (desktop Chrome and Edge). After that it runs offline.
- **Host it yourself:** copy the folder. Serve it over HTTPS (required for installing and offline use).

## Privacy and security

- Data lives in your browser's local storage on this device. It is never sent anywhere.
- A strict Content Security Policy blocks every outside connection, script and font. Check it: open the browser's network tab and use the app.
- **Passphrase (optional):** Privacy & backup > Set passphrase. Data is encrypted with AES-256-GCM using a key derived with PBKDF2-SHA256 (600,000 iterations), via the browser's built-in WebCrypto. The app asks for the passphrase each time it opens. A forgotten passphrase cannot be recovered, so keep a backup.
- **Backups:** Export backup (plain JSON) or Export encrypted (passphrase-protected). Imports are validated and can be merged or replace what is on the device.
- **Moving between devices:** export on one, import on the other. There is no sync, by design.

What this does not protect against: malware or someone with your unlocked device, a weak passphrase, and the host you download the app from (use a host you control, or compare the SHA-256 checksums in `CHECKSUMS.txt`). Clearing site data deletes your log, so export backups regularly.

## Files

`index.html`, `app.js`, `style.css`, `sw.js` (offline cache), `manifest.webmanifest`, icons.

## License

MIT, see `LICENSE`.
