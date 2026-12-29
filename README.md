# Photo Booth

A browser-based camera and photo-filter studio. Capture a three-second countdown photo, apply one of twelve visual filters, review photos, download PNGs and remove individual images from the session.

## Privacy first

- The camera starts only when you select **Start Camera**.
- The app requests video, never microphone audio. Stop Camera releases camera tracks; navigating away also releases them.
- Photos are processed locally with Canvas. They are not uploaded or stored on a server. The gallery is temporary; download photos before closing the page.
- The gallery holds up to 30 captures at a time.

## Run locally

Use a browser with getUserMedia support. Camera access works on HTTPS or localhost.

```bash
python -m http.server 8000
```

Open http://localhost:8000/. For deployment, the static folder can be hosted on any HTTPS static host.

## Tests

```bash
node --test tests/booth.test.mjs
```

Tests use mocked camera devices; an actual camera permission and capture check must be performed in a browser with a webcam.
