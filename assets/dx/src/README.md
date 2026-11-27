# Site runtime source

`dx.js` is built from these files (Three.js, GSAP ScrollTrigger, Lenis):

    npm i three@0.170 gsap lenis esbuild
    npx esbuild assets/dx/src/main.js --bundle --minify --format=iife --target=es2019 --outfile=assets/dx/dx.js

Portfolio screenshots load live from WordPress mShots. To use your own images, replace the
`data-shot` URL on any card in `portfolio/index.html` with a file under `/portfolio/shots/`.
