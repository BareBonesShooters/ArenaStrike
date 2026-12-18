// In-page helpers shared by shots and perf: build a map with a fixed seed, place the camera at a named view,
// render one frame (with every post pass) and read it back.
export const VIEWS = {
  // the lobby orbit pose: whole map from above
  overview: "cam.fov=58;cam.position.set(Math.sin(.72)*34,18,Math.cos(.72)*34);cam.lookAt(-3,2,-5);",
  // standing at the player spawn, looking at the middle of the map
  eye: "{const s=freeSpot(0,H-8);const y=floorAt(s.x,s.z,30)||0;cam.fov=75;cam.position.set(s.x,y+1.7,s.z);cam.lookAt(0,y+1.4,0);}",
  // knee height, grazing the ground: catches z-fighting, stripes, shadow acne
  ground: "cam.fov=75;cam.position.set(16,.9,11);cam.lookAt(0,.4,0);",
  // mid-height three-quarter view of the far side
  mid: "cam.fov=70;cam.position.set(-22,7,18);cam.lookAt(6,1.5,-6);",
};

export const MAPS = {
  outdoor: ["meadow", "sunset", "frost", "neon", "desert", "autumn", "toxic", "ruin"],
  levels: ["hollow", "dunes", "corrupt", "spire", "frost", "swamp", "forge", "temple"].map(id => "lv:" + id),
};

// tier numbers: 0 Ultra, 1 High, 2 Medium, 3 Low, 4 Potato
export const TIER_NAMES = ["ultra", "high", "medium", "low", "potato"];

// code: camera code to run instead of VIEWS[view] (tools/make-map-thumbs.mjs has its own banner cameras; view then only seeds the random numbers)
// pre: code run just before the world is built (tools/make-map-thumbs.mjs changes the sky and light of a theme with it)
// returns {png (data url), calls, tris, ms}
export async function renderView(page, { map, view, tier, seed = 777, png = true, reps = 1, code = VIEWS[view], pre = "" }) {
  return page.evaluate(({ map, view, tier, seed, png, code, reps, pre }) => {
    if (S.gfx !== tier) Q.set(tier);
    state = "lobby";
    const lv = map.startsWith("lv:") ? map.slice(3) : null;
    const key = lv ? "lv_" + lv : map;
    const hash = str => { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
    if (window.__built !== key + seed) {
      window.__reseed(hash(key));
      // the title showreel adds its own actors (bots, runners) that clearEnts does not own; which segment is playing depends on load
      // timing, so stop it first or the numbers and pictures change with how long the page took to boot
      try { Title.end(); } catch (e) {}
      // Title.end() enters the lobby, whose backdrop rebuilds the world 600 ms later on Medium and up (js/10g-backdrop.js): the view must keep the world built below, so the harness takes the scene over like a match does
      try { Backdrop.leave(); } catch (e) {}
      try { clearEnts(); } catch (e) {}
      if (pre) (0, eval)(pre);
      buildWorld(key, seed, lv ? { waves: true, level: lv } : {});
      window.__built = key + seed;
    }
    cam.aspect = innerWidth / innerHeight;
    window.__reseed(hash(key + view));
    (0, eval)(code);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    worldFrame(0.016, 12); Light.frame(0.016);
    const draw = () => { rd.shadowMap.needsUpdate = true; Post.frame(); if (Post.on) Post.render(false); else rd.render(sc, cam); };
    draw(); draw();
    rd.info.autoReset = false; rd.info.reset();
    draw();
    const calls = rd.info.render.calls, tris = rd.info.render.triangles;
    rd.getContext().finish();
    const t0 = performance.now();
    for (let i = 0; i < reps; i++) draw();
    rd.getContext().finish();
    const ms = (performance.now() - t0) / reps;
    rd.info.autoReset = true;
    let url = null;
    if (png) { const c = document.createElement("canvas"); c.width = rd.domElement.width; c.height = rd.domElement.height; c.getContext("2d").drawImage(rd.domElement, 0, 0); url = c.toDataURL("image/png"); }
    return { png: url, calls, tris, ms };
  }, { map, view, tier, seed, png, code, reps, pre });
}

// Camera code for the map review tools (tools/map-shots.mjs, tools/probe-maps.mjs); pass as renderView's `code`.
// centre: the arena middle at eye height, looking out over the walls so the horizon is in frame
// spawn: the player spawn view (same as VIEWS.eye)
// boss: the arena centre, where the boss pack stands, seen from 14 m (an approximation: the real boss spot depends on the level)
export const SPOTS = {
  centre: "cam.fov=70;cam.position.set(0,1.7,0);cam.lookAt(0,7,-110);",
  spawn: VIEWS.eye,
  boss: "cam.fov=62;cam.position.set(14,3.2,14);cam.lookAt(0,1.8,0);",
  // pool: not in the default set (--spots pool): about 3 m beyond the edge of the first liquid patch (Toxic Bog, Molten Forge, Frozen pools...), 1.8 m up, looking down at it,
  // so the liquid fills the frame instead of showing as slivers; maps or tiers without a liquid mesh get the spawn view
  pool: "(()=>{let m=null;sc.traverse(o=>{if(!m&&o.isInstancedMesh&&o.name==='fx:liquid')m=o});if(!m){"+VIEWS.eye+"return}const q=new T.Matrix4();m.getMatrixAt(0,q);q.premultiply(m.matrixWorld);const p=new T.Vector3().setFromMatrixPosition(q),r=Math.max(new T.Vector3().setFromMatrixScale(q).x,2)*.5,d=(r+2.2)*.7071;cam.fov=62;cam.position.set(p.x+d,1.9,p.z+d);cam.lookAt(p.x,.1,p.z)})();",
};
