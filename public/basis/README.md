# Basis transcoder (requerido para KTX2)

Copia desde `node_modules` tras `npm install`:

```bash
cp node_modules/three/examples/jsm/libs/basis/basis_transcoder.js public/basis/
cp node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm public/basis/
```

O el plugin de Vite `copy-basis-transcoder` lo hace en `dev`/`build`.
