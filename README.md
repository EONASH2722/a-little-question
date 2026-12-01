# A Little Question

A small date invitation page with a static front end and a separate Node.js mail endpoint.

## Run locally

Serve this folder with a static file server:

    python -m http.server 8000

In another terminal, start the mail endpoint:

    npm start

For local email delivery, set `RESEND_API_KEY` and `RESEND_TO` in the endpoint process environment. Keep the API key out of `api-config.js` and all browser code. The endpoint defaults to Resend's test sender; Resend permits test delivery to the account owner's address until a sending domain is verified.

## Deploy

The static files are published through GitHub Pages. `api-config.js` contains only the public base URL of the mail endpoint.

The Node.js endpoint can run as a separate web service. Configure these environment variables in the hosting dashboard:

- `RESEND_API_KEY`: a Resend sending key
- `RESEND_TO`: the inbox that should receive date preferences
- `ALLOWED_ORIGINS`: comma-separated trusted website origins

Optionally set `RESEND_FROM` after verifying a sending domain in Resend. Never commit email credentials to the repository.

