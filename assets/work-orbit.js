/* The SVG carries the same map when WebGL, motion preferences or printing
   call for a static view. Case links always belong to the surrounding HTML. */
(() => {
  const charts = document.querySelectorAll("[data-orbit]");
  if (!charts.length || location.protocol === "file:" || matchMedia("(forced-colors: active)").matches) return;

  function makeScene(chart, canvas, gl, T) {
    const renderer = new T.WebGLRenderer({canvas, context: gl, alpha: true, antialias: true});
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const camera = new T.OrthographicCamera(0, 400, 216, 0, .1, 900);
    camera.position.z = 400;
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xf5fcff, 0x7f9eb7, 1.65));
    const sun = new T.DirectionalLight(0xffffff, 2.05);
    sun.position.set(-2, 4, 5);
    scene.add(sun);
    const tilt = -17 * Math.PI / 180;
    const ring = chart.querySelector(".orbit-rings ellipse");
    const rx = Number(ring.getAttribute("rx"));
    const ry = Number(ring.getAttribute("ry"));

    // Orthographic projection keeps each bead centred on its real HTML link.
    // Elevation along the tilted orbit gives the lighting a foreground and back.
    function point(degrees, radiusX, radiusY, depth) {
      const t = degrees * Math.PI / 180;
      const x = radiusX * Math.cos(t), y = radiusY * Math.sin(t);
      return new T.Vector3(200 + x * Math.cos(tilt) - y * Math.sin(tilt),
        108 - x * Math.sin(tilt) - y * Math.cos(tilt), Math.sin(t) * depth);
    }

    function tube(points, thickness, material, segments) {
      const curve = new T.CatmullRomCurve3(points);
      const mesh = new T.Mesh(new T.TubeGeometry(curve, segments, thickness, 6, false), material);
      scene.add(mesh);
      return mesh;
    }

    function arc(start, end, radiusX, radiusY, depth, thickness, material) {
      const steps = Math.max(6, Math.ceil((end - start) / 5));
      const points = Array.from({length: steps + 1}, (_, i) =>
        point(start + (end - start) * i / steps, radiusX, radiusY, depth));
      tube(points, thickness, material, steps);
    }

    const band = new T.MeshPhongMaterial({color: 0x95b8cc, shininess: 24});
    arc(0, 360, rx, ry, 32, 1.05, band);
    arc(0, 360, rx + 4.5, ry + 2.5, 32, .32, band);
    arc(0, 360, 91, 42, -36, .85, band);

    const globe = new T.Group();
    globe.position.set(200, 108, -4);
    globe.rotation.set(.23, -.31, -tilt);
    globe.scale.set(2.25, 1.15, 1);
    const globeRadius = 34;
    globe.add(new T.Mesh(new T.SphereGeometry(globeRadius, 48, 24),
      new T.MeshPhongMaterial({color: 0xc9e1ed, shininess: 22, specular: 0x779aad})));
    const gridMaterial = new T.LineBasicMaterial({color: 0x769cb2});
    function globeLine(position) {
      const vertices = Array.from({length: 97}, (_, i) => position(2 * Math.PI * i / 96));
      globe.add(new T.Line(new T.BufferGeometry().setFromPoints(vertices), gridMaterial));
    }
    const radius = globeRadius + .27;
    for (const latitude of [-.66, 0, .66]) {
      globeLine(t => new T.Vector3(radius * Math.cos(latitude) * Math.cos(t),
        radius * Math.sin(latitude), radius * Math.cos(latitude) * Math.sin(t)));
    }
    for (let i = 0; i < 5; i++) {
      const longitude = Math.PI * i / 5;
      globeLine(t => new T.Vector3(radius * Math.cos(longitude) * Math.cos(t),
        radius * Math.sin(t), radius * Math.sin(longitude) * Math.cos(t)));
    }
    scene.add(globe);

    const groups = new Map();
    for (const sector of chart.querySelectorAll(".orbit-sectors path")) {
      const theme = sector.dataset.theme;
      const base = new T.Color(getComputedStyle(sector).getPropertyValue("--sector-ink").trim());
      const material = new T.MeshPhongMaterial({color: base, shininess: 48, specular: 0x7092a6});
      const start = Number(sector.dataset.start), end = Number(sector.dataset.end);
      arc(start, end, rx, ry, 32, 2.05, material);
      const destination = point((start + end) / 2, rx, ry, 32);
      tube([new T.Vector3(200, 108, -1), destination], .5, band, 4);
      groups.set(theme, {material, base});
    }
    const sphere = new T.SphereGeometry(1, 18, 12);
    const beads = [];
    for (const node of chart.querySelectorAll(".orbit-points circle")) {
      const {theme, case: slug, angle} = node.dataset;
      const bead = new T.Mesh(sphere, groups.get(theme).material);
      bead.position.copy(point(Number(angle), rx, ry, 32));
      bead.position.z += 1.9;
      const size = chart.dataset.orbit === "full" ? 3.5 : 3.9;
      bead.scale.setScalar(size);
      scene.add(bead);
      beads.push({bead, theme, slug, size});
    }
    let hovered = null, focused = null, visible = true, pending = false;
    function draw() {
      pending = false;
      if (!visible || document.hidden || gl.isContextLost()) return;
      const {width, height} = canvas.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(Math.round(width), Math.round(height), false);
      renderer.render(scene, camera);
      chart.classList.add("orbit-ready");
    }
    function requestDraw() {
      if (!pending && visible && !document.hidden) {
        pending = true;
        requestAnimationFrame(draw);
      }
    }
    function highlight() {
      const active = hovered || focused;
      for (const [theme, group] of groups) {
        group.material.color.copy(group.base);
        if (active && theme !== active.dataset.theme) group.material.color.lerp(new T.Color(0xa0b8c8), .58);
      }
      for (const {bead, theme, slug, size} of beads) {
        const selected = active?.dataset.theme === theme && (!active.dataset.case || active.dataset.case === slug);
        bead.scale.setScalar(selected ? size * 1.34 : size);
      }
      requestDraw();
    }
    function activeLink(node) {
      return node instanceof Element ? node.closest("a[data-theme]") : null;
    }
    chart.addEventListener("pointerover", e => { hovered = activeLink(e.target); highlight(); });
    chart.addEventListener("pointerout", e => { hovered = chart.contains(e.relatedTarget) ? activeLink(e.relatedTarget) : null; highlight(); });
    chart.addEventListener("focusin", e => { focused = activeLink(e.target); highlight(); });
    chart.addEventListener("focusout", e => { focused = chart.contains(e.relatedTarget) ? activeLink(e.relatedTarget) : null; highlight(); });
    canvas.addEventListener("webglcontextlost", () => chart.classList.remove("orbit-ready"));
    canvas.addEventListener("webglcontextrestored", requestDraw);
    document.addEventListener("visibilitychange", requestDraw);
    new ResizeObserver(requestDraw).observe(canvas);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) requestDraw(); }).observe(chart);
    // Interaction is instant. There is no rotation or animation loop in either motion setting.
    draw();
  }

  async function enhance(chart) {
    const canvas = document.createElement("canvas");
    canvas.className = "orbit-canvas";
    canvas.setAttribute("aria-hidden", "true");
    try {
      const gl = canvas.getContext("webgl2", {alpha: true, antialias: true, powerPreference: "low-power"});
      if (!gl) return;
      const three = await import("./vendor/three/three.module.min.js");
      chart.prepend(canvas);
      makeScene(chart, canvas, gl, three);
    } catch {
      chart.classList.remove("orbit-ready");
      canvas.remove();
    }
  }
  if (!("IntersectionObserver" in window) || !("ResizeObserver" in window)) return;
  const initial = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        initial.unobserve(entry.target);
        enhance(entry.target);
      }
    }
  }, {rootMargin: "160px"});
  for (const chart of charts) initial.observe(chart);
})();
