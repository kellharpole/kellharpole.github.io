import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = s => document.querySelector(s);

export function mountViewer(models) {
  const el = $('#viewer'), wrap = $('#vwrap'), load = $('#vload'), bar = $('#vbar'), hint = $('#vhint');
  const W = () => el.clientWidth, H = () => el.clientHeight;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(W(), H());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  el.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffe2c4, 1.6); key.position.set(2, 3, 1.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd08a, 0.9); rim.position.set(-2.5, 1, -2); scene.add(rim);

  const cam = new THREE.PerspectiveCamera(32, W() / H(), 0.001, 100);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.autoRotate = true; controls.autoRotateSpeed = 1.1;

  // soft contact shadow + faint polar grid ("instrument" floor)
  const sh = document.createElement('canvas'); sh.width = sh.height = 256;
  { const g = sh.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  const grid = new THREE.PolarGridHelper(1, 12, 6, 64, 0x2a3b30, 0x1d2a22); scene.add(grid);

  let home = null, current = null;
  const cache = new Map();

  function frame(obj) {
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    obj.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
    const r = Math.max(size.x, size.z) * 0.5, rad = size.length() * 0.5;
    shadow.scale.setScalar(r * 3.2); shadow.position.y = 0.0005 * rad;
    grid.scale.setScalar(r * 2.4);
    const dist = rad / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * 1.05;
    const dir = new THREE.Vector3(0.9, 0.85, 1.2).normalize();
    controls.target.set(0, size.y * 0.35, 0);
    cam.position.copy(dir.multiplyScalar(dist)).add(controls.target);
    cam.near = rad / 100; cam.far = rad * 60; cam.updateProjectionMatrix();
    controls.minDistance = rad * 0.5; controls.maxDistance = rad * 8;
    controls.update();
    home = { pos: cam.position.clone(), target: controls.target.clone() };
  }

  function orient(root) {
    // KiCad exports are Z-up: if the thinnest axis is Z, lay the board flat.
    const s = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    if (s.z < s.y && s.z <= s.x) root.rotation.x = -Math.PI / 2;
    const g = new THREE.Group(); g.add(root); return g;
  }

  function fetchModel(url) {
    if (cache.has(url)) return Promise.resolve(cache.get(url));
    const progress = e => { if (e.total) bar.style.width = (e.loaded / e.total * 100).toFixed(0) + '%'; };
    return new Promise((res, rej) => {
      if (/\.stl$/i.test(url)) new STLLoader().load(url, geo => {
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1d5c3a, metalness: .2, roughness: .55 }));
        const g = orient(m); cache.set(url, g); res(g);
      }, progress, rej);
      else new GLTFLoader().load(url, gl => {
        gl.scene.traverse(o => { if (o.isMesh && o.material) { o.material.side = THREE.DoubleSide; } });
        const g = orient(gl.scene); cache.set(url, g); res(g);
      }, progress, rej);
    });
  }

  async function show(i) {
    load.style.display = 'grid'; bar.style.width = '0';
    try {
      const g = await fetchModel(models[i].path);
      if (current) scene.remove(current);
      g.position.set(0, 0, 0); scene.add(g); current = g; frame(g);
      load.style.display = 'none';
    } catch { load.innerHTML = '<div>could not load model</div>'; }
  }

  // controls UI
  const spin = $('#vspin');
  const setSpin = on => { controls.autoRotate = on; spin.classList.toggle('on', on); };
  spin.onclick = () => setSpin(!controls.autoRotate);
  controls.addEventListener('start', () => { setSpin(false); hint.style.opacity = 0; });
  $('#vreset').onclick = () => { if (home) { cam.position.copy(home.pos); controls.target.copy(home.target); controls.update(); } };
  $('#vfull').onclick = () => document.fullscreenElement ? document.exitFullscreen() : wrap.requestFullscreen?.();
  document.querySelectorAll('#vseg button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#vseg button').forEach(x => x.classList.toggle('on', x === b)); show(+b.dataset.i);
  });

  new ResizeObserver(() => { renderer.setSize(W(), H()); cam.aspect = W() / H(); cam.updateProjectionMatrix(); }).observe(el);
  let visible = true; new IntersectionObserver(([e]) => visible = e.isIntersecting).observe(el);
  renderer.setAnimationLoop(() => { if (!visible) return; controls.update(); renderer.render(scene, cam); });
  show(0);
}
