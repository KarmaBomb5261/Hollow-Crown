# The Hollow Crown

A 3D open-world fantasy RPG that runs in the browser, set in Aurenth, a world built from many of the world's mythologies. It plays on phones (in landscape), and on computers with a keyboard and mouse or a gamepad.

## Running it

It is a static site with no build step. Serve this folder from any web server and open `index.html`:

```
python3 -m http.server 8000
```

Then go to http://localhost:8000. Opening the file directly will not work, because browsers block JavaScript modules on `file://` pages. The game loads Three.js and its fonts from the internet, so it needs a connection.

Saves are kept in the browser, separately for each web address.

## Credits

- [Three.js](https://threejs.org) r160 (MIT)
- Scanned textures and props from [Poly Haven](https://polyhaven.com) (CC0)
- Human body from the [MakeHuman](http://www.makehumancommunity.org) base mesh (CC0)
- Cinzel and Alegreya from Google Fonts (Open Font License)
