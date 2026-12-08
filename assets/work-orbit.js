/* The SVG carries the same map when WebGL, motion preferences or printing
   call for a static view. Case links always belong to the surrounding HTML. */
(() => {
  const charts = document.querySelectorAll("[data-orbit]");
  if (!charts.length || location.protocol === "file:" || matchMedia("(forced-colors: active)").matches) return;

  function makeScene(chart, canvas, gl, T) {
    const renderer = new T.WebGLRenderer({canvas, context: gl, alpha: true, antialias: true});
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const camera = new T.OrthographicCamera(0, 400, 234, -18, .1, 900);
    camera.position.z = 400;
    const scene = new T.Scene();
    const rad = Math.PI / 180;
    const pale = new T.Color(0xb1c4d0);
    function line(parent, points, material) {
      const geometry = new T.BufferGeometry().setFromPoints(points);
      parent.add(new T.Line(geometry, material));
    }

    // Only front-facing longitudes and parallels leave ink on the page.
    // The depth mask does not paint a shaded sphere over the illustration.
    const globe = new T.Group();
    globe.position.set(200, 108, 0);
    globe.rotation.set(-20 * rad, 0, -21 * rad, "ZXY");
    scene.add(globe);
    const depthMask = new T.Mesh(new T.SphereGeometry(60.6, 64, 40),
      new T.MeshBasicMaterial({colorWrite: false}));
    depthMask.renderOrder = -5;
    globe.add(depthMask);
    const minor = new T.LineBasicMaterial({color: 0x69869a, transparent: true, opacity: .74});
    const major = new T.LineBasicMaterial({color: 0x3f5d70, transparent: true, opacity: .94});
    const radius = 61;
    function globePoint(lon, lat) {
      return new T.Vector3(radius * Math.cos(lat) * Math.cos(lon), radius * Math.sin(lat),
        radius * Math.cos(lat) * Math.sin(lon));
    }
    for (let lon = 0; lon < 360; lon += 15) {
      const points = Array.from({length: 49}, (_, i) => globePoint(lon * rad, (i * 180 / 48 - 90) * rad));
      line(globe, points, lon === 0 ? major : minor);
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const points = Array.from({length: 97}, (_, i) => globePoint(i * Math.PI / 48, lat * rad));
      line(globe, points, lat === 0 ? major : minor);
    }
    const rim = Array.from({length: 121}, (_, i) => {
      const t = 2 * Math.PI * i / 120;
      return new T.Vector3(200 + radius * Math.cos(t), 108 + radius * Math.sin(t), .3);
    });
    line(scene, rim, major);

    // Each coloured plane is also the source of its HTML hit coordinates.
    function point(degrees, track) {
      const t = degrees * rad, x = track.rx * Math.cos(t), y = track.ry * Math.sin(t);
      const {tilt} = track;
      return new T.Vector3(200 + x * Math.cos(tilt) - y * Math.sin(tilt),
        108 - x * Math.sin(tilt) - y * Math.cos(tilt), Math.sin(t) * 40);
    }
    const groups = new Map();
    for (const sector of chart.querySelectorAll(".orbit-sectors path")) {
      const {theme, rx, ry, tilt, start, end, shape} = sector.dataset;
      const base = new T.Color(getComputedStyle(sector).getPropertyValue("--sector-ink").trim());
      const ink = new T.MeshBasicMaterial({color: base});
      const guide = new T.LineBasicMaterial({color: base, transparent: true, opacity: .38});
      const track = {rx: Number(rx), ry: Number(ry), tilt: Number(tilt) * rad, shape: Number(shape), ink, guide, base};
      groups.set(theme, track);
      const outline = Array.from({length: 145}, (_, i) => point(i * 2.5, track));
      line(scene, outline, guide);
      const a = Number(start), length = Number(end) - a;
      const steps = Math.max(24, Math.ceil(length / 2.5));
      const path = Array.from({length: steps + 1}, (_, i) => point(a + length * i / steps, track));
      const curve = new T.CatmullRomCurve3(path);
      scene.add(new T.Mesh(new T.TubeGeometry(curve, steps, .68, 5, false), ink));
    }
    const symbols = [new T.CircleGeometry(1, 24), new T.CircleGeometry(1.16, 4, Math.PI / 2),
      new T.CircleGeometry(1.25, 3, Math.PI / 2), new T.PlaneGeometry(1.77, 1.77)];
    const paper = new T.MeshBasicMaterial({color: 0xe6f1f9});
    const beads = [];
    for (const node of chart.querySelectorAll(".orbit-points [data-case]")) {
      const {theme, case: slug, angle} = node.dataset;
      const track = groups.get(theme), geometry = symbols[track.shape];
      const mark = new T.Group();
      mark.position.copy(point(Number(angle), track));
      mark.position.z += 2;
      const edge = new T.Mesh(geometry, paper);
      edge.scale.setScalar(1.32);
      const ink = new T.Mesh(geometry, track.ink);
      ink.position.z = .3;
      mark.add(edge, ink);
      const size = chart.dataset.orbit === "full" ? 3.05 : 3.4;
      mark.scale.setScalar(size);
      scene.add(mark);
      beads.push({bead: mark, theme, slug, size});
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
        group.ink.color.copy(group.base);
        const muted = active && theme !== active.dataset.theme;
        if (muted) group.ink.color.lerp(pale, .58);
        group.guide.opacity = muted ? .18 : .38;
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
      chart.querySelector(".orbit-stage").prepend(canvas);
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
