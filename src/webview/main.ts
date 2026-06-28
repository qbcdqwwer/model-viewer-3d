import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

declare global {
  interface Window {
    __FBX_URI__: string;
    __MODEL_EXT__: string;
  }
}

const container = document.getElementById("canvas-container") as HTMLDivElement;
const overlay = document.getElementById("overlay") as HTMLDivElement;
const info = document.getElementById("info") as HTMLDivElement;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1e1e1e);

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  100000
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

// Lighting
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.5);
hemi.position.set(0, 200, 0);
scene.add(hemi);

const dir = new THREE.DirectionalLight(0xffffff, 2.0);
dir.position.set(1, 1, 1);
scene.add(dir);

const grid = new THREE.GridHelper(1000, 20, 0x555555, 0x333333);
scene.add(grid);

function frameObject(object: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const maxDim = Math.max(size.x, size.y, size.z) || 1;

  // Scale grid to roughly match the model footprint.
  const gridScale = maxDim / 50;
  grid.scale.setScalar(gridScale > 0 ? gridScale : 1);
  grid.position.y = box.min.y;

  controls.target.copy(center);

  const fov = (camera.fov * Math.PI) / 180;
  const dist = (maxDim / 2 / Math.tan(fov / 2)) * 1.6;
  camera.position.set(
    center.x + dist * 0.7,
    center.y + dist * 0.5,
    center.z + dist
  );
  camera.near = maxDim / 1000;
  camera.far = maxDim * 100;
  camera.updateProjectionMatrix();
  controls.update();

  return { size, center };
}

function countStats(object: THREE.Object3D) {
  let meshes = 0;
  let triangles = 0;
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      meshes++;
      const geom = mesh.geometry as THREE.BufferGeometry;
      if (geom.index) {
        triangles += geom.index.count / 3;
      } else if (geom.attributes.position) {
        triangles += geom.attributes.position.count / 3;
      }
    }
  });
  return { meshes, triangles };
}

const defaultMaterial = () =>
  new THREE.MeshStandardMaterial({
    color: 0xaaaaaa,
    metalness: 0.1,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });

function baseUrl(url: string): string {
  return url.substring(0, url.lastIndexOf("/") + 1);
}

function geometryToObject(geom: THREE.BufferGeometry): THREE.Object3D {
  if (!geom.attributes.normal) {
    geom.computeVertexNormals();
  }
  const hasFaces = geom.index ? geom.index.count > 0 : false;
  if (hasFaces) {
    return new THREE.Mesh(geom, defaultMaterial());
  }
  // No faces -> render as a point cloud.
  const mat = new THREE.PointsMaterial({
    size: 1,
    sizeAttenuation: true,
    vertexColors: !!geom.attributes.color,
    color: geom.attributes.color ? 0xffffff : 0xaaaaaa,
  });
  return new THREE.Points(geom, mat);
}

async function loadModel(
  url: string,
  ext: string
): Promise<THREE.Object3D> {
  switch (ext) {
    case "glb":
    case "gltf": {
      const gltf = await new GLTFLoader().loadAsync(url);
      return gltf.scene;
    }
    case "fbx": {
      return await new FBXLoader().loadAsync(url);
    }
    case "obj": {
      const objText = await (await fetch(url)).text();
      const objLoader = new OBJLoader();
      const mtlMatch = objText.match(/^\s*mtllib\s+(.+)\s*$/m);
      if (mtlMatch) {
        try {
          const mtlLoader = new MTLLoader();
          mtlLoader.setPath(baseUrl(url));
          mtlLoader.setResourcePath(baseUrl(url));
          const materials = await mtlLoader.loadAsync(mtlMatch[1].trim());
          materials.preload();
          objLoader.setMaterials(materials);
        } catch (e) {
          console.warn("[FBX Viewer] .mtl not loaded, using default material", e);
        }
      }
      return objLoader.parse(objText);
    }
    case "stl": {
      const geom = await new STLLoader().loadAsync(url);
      return geometryToObject(geom);
    }
    case "ply": {
      const geom = await new PLYLoader().loadAsync(url);
      return geometryToObject(geom);
    }
    default:
      throw new Error(`Unsupported file type: .${ext}`);
  }
}

async function load() {
  try {
    const url = window.__FBX_URI__;
    const ext = (window.__MODEL_EXT__ || "").toLowerCase();
    const object = await loadModel(url, ext);

    scene.add(object);
    const { size } = frameObject(object);

    // Scale point clouds' point size relative to the model.
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    object.traverse((child) => {
      const pts = child as THREE.Points;
      if ((pts as any).isPoints) {
        (pts.material as THREE.PointsMaterial).size = maxDim / 300;
      }
    });

    const { meshes, triangles } = countStats(object);

    info.textContent =
      `Meshes: ${meshes}  |  Triangles: ${Math.round(triangles).toLocaleString()}\n` +
      `Size: ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)}\n` +
      `Drag: rotate · Scroll: zoom · Right-drag: pan`;

    overlay.style.display = "none";
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    overlay.innerHTML = `<div class="error">Could not load FBX.<br/><br/>${escapeHtml(
      message
    )}</div>`;
    console.error("[FBX Viewer]", err);
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[c];
  });
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener("resize", onResize);

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

load();
