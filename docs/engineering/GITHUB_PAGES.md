# GitHub Pages project website

## What is published

The `site/` directory is a separate, static project website. It introduces GAME INDUSTRY ATLAS, explains the product modules, documents the trust model and shows the implementation roadmap.

Expected project URL:

`https://f4ntis.github.io/game-industry-atlas/`

The website is published by `.github/workflows/pages.yml` to the `github-pages` environment after a push to `main`. Pull requests validate and package the static site but do not deploy it.

## What GitHub Pages cannot host

The main application is a Next.js server application with dynamic Route Handlers, PostgreSQL/PostGIS queries and planned background workers. GitHub Pages serves static HTML, CSS and JavaScript; it does not run the Node.js application server, API routes or database.

Therefore this Pages website is not the live atlas dashboard. The full application requires a separate deployment with:
- a Node.js-capable host for the Next.js application and API;
- a managed PostgreSQL instance with PostGIS;
- a separate worker process for scheduled ingestion;
- secure environment variables and a database backup policy.

The Pages site may link to the future application URL once a server deployment has been configured.

## Local preview

From the repository root, copy the logo asset into the static site and serve `site/` with any static file server:

```bash
mkdir -p site/assets
cp docs/product/assets/game-industry-atlas-logo.webp site/assets/logo.webp
python3 -m http.server 8000 --directory site
```

Open `http://localhost:8000`.

## Deployment workflow

The workflow:
1. checks out the repository;
2. configures GitHub Pages;
3. copies the user-provided logo into the published artifact;
4. validates local references, responsive CSS, accessibility basics and the sitemap;
5. uploads `site/` as a Pages artifact;
6. deploys on pushes to `main`, never on pull requests.

The workflow uses pinned official GitHub Pages Actions and least-privilege job permissions.

## First-time repository setting

For a repository that has never used GitHub Pages, open **Settings → Pages** and select **GitHub Actions** as the publishing source if GitHub has not enabled the custom workflow automatically. The workflow run and Pages deployment URL are shown in the Actions and Deployments tabs.

## Ownership and limitations

The site is static and contains no credentials, secrets or private source data. The logo is copied from the repository's existing, user-provided asset. The project code remains AGPL-3.0-only; third-party map/data licences remain separate.
