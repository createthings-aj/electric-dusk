# Electric Dusk

[Play Electric Dusk](https://createthings-aj.github.io/electric-dusk/)

Pick Air, Water, Earth, or Fire and fight three bots in Transit Court. Reach eight knockouts or lead when the three-minute timer expires. The game runs in a desktop browser with WebGL 2, a keyboard, and a mouse.

| Fighter | Signature strike | Movement |
| --- | --- | --- |
| Air | Spiral Palm | Wall ride |
| Water | Tidal Sweep | Banked ice turn |
| Earth | Fault Stomp | Wall ramp |
| Fire | Cinder Punch | Wall kick |

Use WASD to move, Shift to sprint, Space to jump, and C to slide. Left-click or press K for a quick elemental attack. Hold to repeat. Right-click or tap J for your signature. Q guards, E activates mobility, and R spends a full Surge meter. Open **Controls & settings** in fighter select for the full controls.

To learn a fighter, select an element and choose **Learn [element] movement**. Practice walks through movement, sprinting and jumping, that element's E mobility, quick attack, signature, and guard in the arena without rivals or a countdown. Finish to start a match, or return to fighter select to try another element.

## Run locally

With Node.js 22 and npm installed, run the following from the repository root.

```sh
npm ci
npm test
npm run build -- dist
```

Serve `dist/` with a static web server, or open the generated `Play.html` to play offline. GitHub Actions tests and publishes the static game to GitHub Pages on pushes to `main`. Third-party license notices are in `licenses/`.
