# wp-react-cli

A CLI tool to quickly scaffold React apps with Webpack, and keep them up to date with one command.

## Features ✨

- React 19 and TypeScript 7
- Webpack 5 dev server with Fast Refresh for `.tsx` and `.jsx`
- Production builds that are minified and gzipped
- A small setup with config files you can read and edit
- One command to upgrade existing projects

## Requirements

Node.js 22.18+ (22.x) or 24.11+

## Quick Start

```sh
npx wp-react-cli@latest myProject
cd myProject
npm start
```

This creates the `myProject` folder and installs its dependencies. Your app runs at http://localhost:4000.

To install the CLI globally instead:

```sh
npm install -g wp-react-cli
wp-react-cli myProject
```

## Commands

| Command | What it does |
| --- | --- |
| `wp-react-cli <projectName>` | Create a new project |
| `wp-react-cli upgrade` | Upgrade the project in the current folder |
| `wp-react-cli upgrade --dry-run` | Show what an upgrade would change, without changing anything |

Inside a project:

| Command | What it does |
| --- | --- |
| `npm start` | Start the dev server on port 4000 |
| `npm run build` | Build for production into the `dist` folder |

## Project Structure

```
myProject/
├─ public/
│  └─ index.html
├─ src/
│  ├─ App.css
│  ├─ App.tsx
│  ├─ index.tsx
│  └─ types.d.ts
├─ webpack/
│  ├─ webpack.common.js
│  ├─ webpack.dev.js
│  └─ webpack.prod.js
├─ .babelrc
├─ .gitignore
├─ package.json
└─ tsconfig.json
```

## Upgrade an Existing Project

Commit your work, then run this inside a project you created with wp-react-cli:

```sh
npx wp-react-cli@latest upgrade
```

It upgrades the template's packages and config files, then installs them. Run `npm run build` afterwards to check that everything still works.

- **Your code:** existing source files and packages you added yourself are not changed. A missing `.gitignore` or `src/types.d.ts` is added.
- **Config files you edited:** these are kept. The new version is saved next to each one as `.new`, for example `webpack.common.js.new`. Merge what you need, then delete the `.new` file.
- **If the install fails:** `package.json`, the lockfile and your config files are restored.

Projects created with version 0.1.0 are not supported.

## License

ISC
