# CMA-CAT Study Hub — GitHub Pages edition

This is the Phase 1 Astro + React + TypeScript website, prepared for automatic free deployment through GitHub Pages.

## Deploy using an Android phone

1. Download this ZIP and extract it using your phone's Files app.
2. Open https://github.com and sign in.
3. Create a **Public** repository named exactly `cma-cat-study-hub`.
4. Open the new repository, choose **Add file → Upload files**, and upload the *contents* of the extracted project folder. Upload the `.github` folder too. If the GitHub mobile page hides upload options, open GitHub in Chrome and enable **Desktop site** from the browser menu.
5. Commit the uploaded files to the `main` branch.
6. In the repository, open **Settings → Pages**.
7. Under **Build and deployment → Source**, choose **GitHub Actions**.
8. Open the **Actions** tab. Wait for **Build and deploy CMA-CAT Study Hub** to finish with a green check mark.
9. Your website will be available at:

   `https://YOUR-GITHUB-USERNAME.github.io/cma-cat-study-hub/`

Replace `YOUR-GITHUB-USERNAME` with your actual GitHub username.

## If the workflow does not start

- Confirm that the repository is named `cma-cat-study-hub`.
- Confirm that the default branch is `main`.
- Confirm that the `.github/workflows/deploy.yml` file was uploaded.
- In **Settings → Pages**, choose **GitHub Actions** as the source.
- Open **Actions** and inspect the failed run for its error message.

## Run locally (optional)

Requires Node.js 20 or newer:

```bash
npm install
npm run dev
```

## Phase 1 scope

This is the responsive frontend foundation only. Supabase authentication/database, Google Drive synchronization, question importing, live MCQ practice, mock tests, student dashboard and leaderboard are not active yet. Their pages are placeholders for later development phases.

The website is static on GitHub Pages. Backend features will need a separately configured service such as Supabase and suitable server-side functions before they can work.

## Before public launch

- Replace placeholder contact and legal-policy content.
- Connect and test the Supabase backend in a later phase.
- Add a custom domain if desired, then update canonical and sitemap settings.
- Apply for AdSense only after the site has substantial original, useful content and meets the current AdSense policies.
