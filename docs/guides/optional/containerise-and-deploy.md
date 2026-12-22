# Containerise and Deploy
*Group: Build more · Linked story: US-16 (attachments with FileVault)*

## Why it matters
Software only creates value once it runs somewhere other than your laptop. Packaging the app and deploying it shows whether your configuration, secrets handling and health checks actually work, and agents are prone to writing infrastructure that works once and is insecure.

## What done looks like
- HelpDesk Lite and its database run with one command locally (e.g. Docker Compose).
- The app is deployed to a cloud environment, using a sandbox or personal account and never client infrastructure, or deployment is fully automated up to the final step.
- `/health` (US-10) is used as the container or platform health check.

## Key ideas
- **Configuration from the environment.** The same image runs everywhere, and only environment variables and secrets change.
- **Small, reproducible images.** Pinned base images, multi-stage builds and no build tools in the final image.
- **Infrastructure as code.** If you can't recreate it from the repo, it isn't really done.
- **DevOps alumni:** reuse your FileVault infrastructure for ticket attachments (US-16).

## Tips
- Start with a working local `docker compose up`, then deploy.
- Ask the agent to explain every line of a Dockerfile or Terraform file it writes, and check the explanations.
- Add an image build and scan to CI. It links with the *CI, Security and Quality Gates* module.
- Tear down cloud resources when you're done, and record how in the README.

## Watch out for
- Secrets baked into images or committed to config files.
- Containers running as root, or `latest` tags everywhere.
- Agents opening ports or permissions wider than needed "to make it work".
- Forgotten cloud resources running up costs.

## Questions to ask yourself
- Could someone deploy this from the README alone?
- What happens to the data when the container restarts?
- What is publicly reachable, and should it be?

## Go further
- Deploy automatically from `main` through CI.
- Combine with *Observability* for logs and metrics from the running service.
