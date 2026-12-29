# wp-react-cli  
A CLI tool to quickly scaffold React apps with Webpack.  

## Requirements
- Node.js 22.18+ (22.x) or 24.11+

## Installation 
Install globally via npm:  
```sh
npm install -g wp-react-cli

```
## Usage
```sh
wp-react-cli myProject

```

This will generate a minimal React setup inside the myProject folder.

## Start the Development Server 

After installation, navigate to your project and start the server:

```sh
cd myProject  
npm start  

```

Your React app will be available at: http://localhost:4000

## Build for Production

```sh
npm run build

```

The optimized build is written to the dist folder.

## Features ✨
- React 19 and TypeScript 7
- Webpack 5 dev server with Fast Refresh for `.tsx` and `.jsx`
- Lightweight Webpack setup
- Minimal dependencies for faster builds
- Automatic project structure generation
