# Personal Portfolio

A lightweight personal intro page and project gallery built with plain HTML, CSS and JavaScript.

## Preview locally

Open `index.html` in your browser. No build step or package installation is required.

## Before publishing

1. Replace every `YOUR_GITHUB_USERNAME` with your GitHub username.
2. Replace `Your Name` with your preferred display name.
3. Update the sample project cards and links in `index.html`.
4. Put project-specific static pages under `projects/<project-name>/`.
5. For Crazy Game, update the iframe URL in `playground/crazy-game/index.html` if embedding is permitted by the game host.

## Publish with GitHub Pages

1. Create a repository named exactly `<YOUR_GITHUB_USERNAME>.github.io`.
2. Upload the contents of this folder to the repository root (not the outer `portfolio-site` folder).
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main` and folder `/(root)`, then Save.
6. Wait for the Pages deployment to finish. Your site will be at `https://<YOUR_GITHUB_USERNAME>.github.io/`.

GitHub Pages publishes static HTML, CSS and JavaScript. The `index.html` file in the publishing root is the site entry point; `README.md` remains the repository's description and is not the rendered website homepage.

## Structure

- `index.html` — personal homepage
- `assets/css/site.css` — shared visual styles
- `assets/js/site.js` — gallery filter interaction
- `projects/` — independent project showcase pages
- `playground/` — experiments and embedded games

No framework, build tool, or external JavaScript dependency is required.
