#!/bin/bash
set -e
cd "$(dirname "$0")"
{
  echo "import * as THREE from 'three';"
  echo "import { OrbitControls } from 'three/addons/controls/OrbitControls.js';"
  echo "import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';"
  echo "import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';"
  cat state.js data.js sim.js scene.js steps.js stage2a.js mpcode.part stage2b.js stage2c.js dash.js parts.js ui.js
} > app.mjs
{
  cat head.html
  cat <<'IM'
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"
} }
</script>
<script type="module">
IM
  cat app.mjs
  echo "</script>"
} > turbidity-prototype.html
