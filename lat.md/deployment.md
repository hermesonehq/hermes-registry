# Registry deployment

Registry Web runs a maintained Next.js release from the web package lockfile. The release workflow builds the registry image and publishes it to GHCR.

## Container logs

The Compose app rotates Docker JSON logs at 20 MB per file and keeps five files to bound disk use. Docker applies these options when the app container is created.
