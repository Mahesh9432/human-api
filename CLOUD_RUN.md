# Human API — Cloud Run deployment

Cloud Run serves the same Firebase-powered browser application that is available on GitHub Pages. It does not start the older Express/local-storage backend. The Docker image copies only the public app, stylesheet, logo, public Firebase web configuration and static HTTP server. Both deployments use the same existing Firebase Authentication and Firestore project.

## Deploy from Google Cloud Shell

Use an account with access to the Google Cloud project human-api-561de. Cloud Run deployment requires billing and permission to enable APIs, build containers and deploy public services. Review any billing prompts before continuing.

```bash
git clone https://github.com/Mahesh9432/human-api.git
cd human-api
gcloud config set project human-api-561de
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
gcloud run deploy human-api --source . --region asia-south1 --allow-unauthenticated --min-instances=0 --max-instances=2
gcloud run services describe human-api --region asia-south1 --format='value(status.url)'
```

If an organization policy blocks the allUsers IAM binding, use the Cloud Run public access setting permitted by the project administrator; do not make the database public. Copy the actual URL printed by gcloud; do not guess the hostname. Add its hostname (without https:// or path) under Firebase Authentication > Settings > Authorized domains. Keep existing GitHub Pages domain authorized. If the API key has HTTP-referrer restrictions, authorize the new origin as well.

Open the service URL in a private window. Confirm it shows the app without Cloud IAM sign-in. Test email/password or Google login with two independent accounts, check-in, question, observation and Campus Pulse updates. The /healthz endpoint can be used to check basic availability. Keep the service deployed and publicly accessible through judging. Minimum instances 0 can introduce occasional cold starts; setting a minimum of 1 can incur ongoing charges. Do not change this without reviewing costs.

## Submission links

- Cloud Run: use the actual service URL from gcloud.
- Public code: https://github.com/Mahesh9432/human-api
- Existing fallback: https://mahesh9432.github.io/human-api/

Gemini is not integrated into the current Firebase browser application. No private AI key is included in the container or frontend.
