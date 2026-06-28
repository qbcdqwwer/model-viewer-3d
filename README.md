# FBX Viewer

Preview 3D models directly inside VS Code. Click a supported model file in the
Explorer and it opens in an interactive 3D viewer powered by
[three.js](https://threejs.org/).

![FBX Viewer preview](images/preview.png)

## Supported formats

`.fbx` · `.glb` · `.gltf` · `.obj` (with sibling `.mtl`) · `.stl` · `.ply`
(point clouds are rendered as points).

## Features

- Opens supported model files as a custom editor (no external app needed)
- Orbit controls: **drag** to rotate, **scroll** to zoom, **right-drag** to pan
- Auto-frames the model and scales a reference grid to fit
- Shows mesh count, triangle count, and bounding-box size

## Develop / Run

```bash
npm install
npm run build      # one-off bundle (esbuild)
npm run watch      # rebuild on change
```

Press **F5** in VS Code to launch an Extension Development Host, then open any
`.fbx` file.

## Package as .vsix

```bash
npm install -g @vscode/vsce
vsce package
```

Then install the generated `.vsix` via the Extensions view →
`···` → *Install from VSIX…*.

## How it works

- `src/extension.ts` registers a `CustomReadonlyEditorProvider` for `*.fbx`.
- The webview (`src/webview/main.ts`) fetches the file as an `ArrayBuffer`,
  parses it with `FBXLoader.parse`, and renders it with three.js.
- `build.js` bundles both the extension (Node/CJS) and the webview
  (browser/ESM, three.js inlined) with esbuild.
