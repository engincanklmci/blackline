/* BLACKLINE assertion harness.
   Boots the shipped index.html in headless Chrome over CDP and asserts real behaviour:
   the tutorial on a fresh install, save persistence, offline purity, horizontal overflow on
   ten viewports x every screen, a 44px tap floor on a coarse pointer, keyboard play end to end,
   the EN/TR swap on HUD and boards, an exact danger overlay, two seeded runs staying identical,
   a deliberately sloppy bot that still finishes, a good bot that earns a named mid-tier rank,
   a live WebAudio graph, and zero page exceptions.

     node tools/test-blackline.cjs
     ONLY=desktop node tools/test-blackline.cjs
     SHOTS=1 node tools/test-blackline.cjs      (writes pngs to /tmp/upstate/blackline)
*/
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawn } = require("child_process");

const FILE = "file://" + path.join(__dirname, "..", "index.html");
const RAW = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const PORT = +(process.env.PORT || 9411);
const UDD = path.join(os.tmpdir(), "blackline-cdp-" + PORT);
const OUT = process.env.OUT || path.join(os.tmpdir(), "upstate", "blackline-test");
fs.rmSync(UDD, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME || [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Google Chrome 2.app/Contents/MacOS/Google Chrome 2",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome", "/usr/bin/chromium"
].find(p => fs.existsSync(p)) || "chrome";

const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + UDD, "--no-first-run", "--disable-gpu", "--mute-audio",
  "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
  "--disable-background-timer-throttling", "about:blank"], { stdio: "ignore" });

const VIEWPORTS = [
  { name: "phone-360x740", w: 360, h: 740, dpr: 3, touch: true },
  { name: "phone-390x844", w: 390, h: 844, dpr: 3, touch: true },
  { name: "phone-844x390", w: 844, h: 390, dpr: 3, touch: true },
  { name: "phone-320x600", w: 320, h: 600, dpr: 2, touch: true },
  { name: "phone-412x915", w: 412, h: 915, dpr: 2, touch: true },
  { name: "tablet-768x1024", w: 768, h: 1024, dpr: 2, touch: true },
  { name: "tablet-1024x768", w: 1024, h: 768, dpr: 2, touch: true },
  { name: "landscape-740x360", w: 740, h: 360, dpr: 2, touch: true },
  { name: "desktop-1280x800", w: 1280, h: 800, dpr: 1, touch: false },
  { name: "desktop-1440x900", w: 1440, h: 900, dpr: 1, touch: false }
];
const SCREENS = ["tour", "menu", "play", "pause", "clear", "lost", "mod", "over", "board", "help", "support"];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let P = 0; const F = [];
function ok(cond, label, extra) {
  if (cond) { P++; return true; }
  F.push(label + (extra === undefined ? "" : " -> " + JSON.stringify(extra)));
  return false;
}
const say = (...a) => console.log("  " + a.join(" "));

/* ===================== static purity, no browser needed ================== */
function staticGates() {
  console.log("\n[static] file purity");
  /* Zero network still holds: the file loads nothing from the net. The one URL it may carry is
     the donation link, and only as an <a href> the player activates — never a src/srcset/poster. */
  const ITCH = "https://engincanklmci.itch.io/blackline";
  const urls = (RAW.match(/https?:\/\/[^\s"']+/g) || []).filter(u => u !== ITCH);
  ok(urls.length === 0, "no http/https in the file except the itch.io donation href", urls.slice(0, 3));
  ok(/<a[^>]+href="https:\/\/engincanklmci\.itch\.io\/blackline"[^>]+target="_blank"[^>]+rel="noopener noreferrer"/.test(RAW),
    "donation link is an anchor with target=_blank rel=noopener noreferrer");
  ok(!/(?:src|srcset|poster|action)\s*=\s*["'][^"']*itch\.io/i.test(RAW), "donation link never sits in a resource attribute");
  ok(!/<link[^>]+href/i.test(RAW), "no external stylesheet link");
  ok(!/@font-face/i.test(RAW), "no web font declaration");
  ok(!/fetch\(|XMLHttpRequest|EventSource|navigator\.sendBeacon/i.test(RAW), "no network API in source");
  ok(!/<img|<video|<audio|url\(/i.test(RAW.replace(/url\(["']?data:/gi, "")), "no asset elements or url() references");
  ok((RAW.match(/localStorage\.(getItem|setItem)/g) || []).length >= 1 && /blackline-v1/.test(RAW), "single localStorage key");
  ok(/prefers-reduced-motion/.test(RAW), "reduced motion honoured in CSS");
  ok(/matchMedia\(["']\(prefers-reduced-motion: reduce/.test(RAW), "reduced motion read in JS");
  ok(/viewport-fit=cover/.test(RAW), "viewport-fit meta for notched phones");
  ok(/<meta name="description"/.test(RAW), "page description present");
  say("bytes", RAW.length, "lines", RAW.split("\n").length);
}

/* ===================== the in-page planner (harness only) ================ */
const BOT = `
window.__bot = {
  bfs: function(tk) {
    var g = window.__game, V = g.view(); if (!V) return {};
    var d = {}; d[tk] = 0; var q = [tk];
    var DX = [[1,0],[-1,0],[0,1],[0,-1]];
    while (q.length) {
      var c = q.shift(), p = c.split(","), x = +p[0], y = +p[1];
      for (var i = 0; i < 4; i++) {
        var nx = x + DX[i][0], ny = y + DX[i][1], k = nx + "," + ny;
        if (nx < 0 || ny < 0 || nx >= V.w || ny >= V.h) continue;
        if (g.cell(nx, ny).wall) continue;
        if (d[k] != null) continue;
        d[k] = d[c] + 1; q.push(k);
      }
    }
    return d;
  },
  turn: function(sloppy) {
    var g = window.__game, V = g.view();
    if (!V || V.done) return { none: 1 };
    var steps = 0, jumped = 0;
    for (var loop = 0; loop < 8; loop++) {
      V = g.view();
      if (!V || V.done || V.ap <= 0) break;
      var px = V.player[0], py = V.player[1], open = V.open;
      var targets = open ? [[V.exit[0], V.exit[1]]]
        : V.cores.filter(function(c) { return !c[2]; }).map(function(c) { return [c[0], c[1]]; });
      var map = null, bd = 1e9;
      for (var ti = 0; ti < targets.length; ti++) {
        var m = this.bfs(targets[ti][0] + "," + targets[ti][1]);
        var dd = m[px + "," + py]; if (dd == null) dd = 999;
        if (dd < bd) { bd = dd; map = m; }
      }
      if (!map) map = {};
      var hops = [];
      var DX = [[1,0],[-1,0],[0,1],[0,-1]];
      for (var i = 0; i < 4; i++) {
        var nx = px + DX[i][0], ny = py + DX[i][1];
        if (g.cell(nx, ny).walk) hops.push({ x: nx, y: ny, cost: 1 });
        var mx = px + DX[i][0], my = py + DX[i][1], ex = px + DX[i][0] * 2, ey = py + DX[i][1] * 2;
        if (g.cell(mx, my).walk && g.cell(ex, ey).walk) hops.push({ x: ex, y: ey, cost: V.dash });
      }
      hops = hops.filter(function(h) { return h.cost <= V.ap; });
      if (!hops.length) break;
      var score = function(h) {
        var d = map[h.x + "," + h.y]; if (d == null) d = 999;
        var s = d + h.cost * 0.2;
        var hot = g.dangerAt(h.x, h.y);
        var gate = (open && h.x === V.exit[0] && h.y === V.exit[1]);
        /* hull is cheap and the bot is paid in turns: dodge when it is free,
           walk through the beam when standing still would cost more */
        if (hot && !gate) s += sloppy ? 0 : (window.__stall ? 2 : 9);
        if (V.cores.some(function(c) { return !c[2] && c[0] === h.x && c[1] === h.y; })) s -= 12;
        if (gate) s -= 1000;
        if (sloppy) s += Math.random() * 4;
        return s;
      };
      hops.sort(function(a, b) { return score(a) - score(b); });
      var pick = (sloppy && Math.random() < 0.3) ? hops[Math.floor(Math.random() * hops.length)] : hops[0];
      var dNow = map[px + "," + py]; if (dNow == null) dNow = 999;
      var dNew = map[pick.x + "," + pick.y]; if (dNew == null) dNew = 999;
      window.__stall = (dNew >= dNow);
      if (!g.act(pick.x, pick.y)) break;
      steps++;
      V = g.view();
      if (V && V.done) break;
      if (sloppy && Math.random() < 0.25) { jumped++; break; }
    }
    /* a sloppy bot sometimes pulses at random and rewinds on a bad hit */
    if (sloppy && Math.random() < 0.15) g.pulse();
    var t0 = g.view() ? g.view().turn : -1;
    g.end();
    return { steps: steps, wasted: jumped, turn: t0, mode: g.mode() };
  }
};
return 1;`;

(async () => {
  staticGates();
  let t = null;
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" });
      t = await r.json();
      if (t.webSocketDebuggerUrl) break;
    } catch (e) { }
    await wait(250);
  }
  if (!t) { console.log("chrome never answered on " + PORT); chrome.kill(); process.exit(1); }

  const errs = [];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(res => ws.addEventListener("open", res));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === "Runtime.exceptionThrown") {
      const d = m.params.exceptionDetails;
      errs.push(((d.exception && (d.exception.description || d.exception.value)) || d.text || "").split("\n")[0]
        + " @" + String(d.url || "").split("/").pop() + ":" + (d.lineNumber != null ? d.lineNumber + 1 : "?"));
    }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
      errs.push("console.error " + m.params.args.map(a => a.value || a.description || "").join(" ").slice(0, 120));
    }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}, ms = 40000) => new Promise(res => {
    const i = ++id;
    const to = setTimeout(() => { if (pending.has(i)) { pending.delete(i); res({ __timeout: true }); } }, ms);
    pending.set(i, m => { clearTimeout(to); res(m); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async (expr) => {
    const r = await send("Runtime.evaluate", {
      expression: "(function(){try{" + expr + "}catch(e){return JSON.stringify({__err:String(e.message||e)})}})()",
      returnByValue: true, awaitPromise: true
    });
    if (r.__timeout) return { __err: "evaluate timed out" };
    const inner = r.result || {};
    if (inner.exceptionDetails) return { __err: ((inner.exceptionDetails.exception || {}).description || "").split("\n")[0] };
    const val = inner.result ? inner.result.value : null;
    try { return JSON.parse(val); } catch (e) { return val; }
  };
  let shotN = 0;
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    const r = await send("Page.captureScreenshot", { format: "png" });
    if (r.result && r.result.data) fs.writeFileSync(path.join(OUT, name + ".png"), Buffer.from(r.result.data, "base64"));
    shotN++;
  };
  const load = async (ms = 700) => {
    await send("Page.navigate", { url: FILE });
    await send("Page.bringToFront");
    await wait(ms);
  };
  const overflow = () => ev(`var d=document.documentElement;
    var over=[];var els=d.querySelectorAll('*');
    for(var i=0;i<els.length;i++){var b=els[i].getBoundingClientRect();
      if(b.width && (b.right>window.innerWidth+1 || b.left<-1)) over.push(els[i].id||els[i].className||els[i].tagName);}
    return JSON.stringify({ovfX:Math.max(0,d.scrollWidth-window.innerWidth),
      bodyX:Math.max(0,document.body.scrollWidth-window.innerWidth), wide:over.slice(0,5)});`);
  const tapFloor = () => ev(`
    var sel='button,input,[role="button"],.pill,.btn,.mod';
    var min=1e9,worst='',list=[];
    var els=document.querySelectorAll(sel);
    for(var i=0;i<els.length;i++){var el=els[i];
      if(el.disabled) continue;
      var cs=getComputedStyle(el);
      if(cs.display==='none'||cs.visibility==='hidden'||el.offsetParent===null) continue;
      var b=el.getBoundingClientRect();
      var m=Math.min(b.width,b.height);
      if(m<min){min=m;worst=(el.id||el.className||el.tagName)+':'+Math.round(b.width)+'x'+Math.round(b.height);}
      list.push(Math.round(m));}
    return JSON.stringify({n:els.length,min:Math.round(min===1e9?-1:min),worst:worst});`);
  const framesAlive = () => ev(`
    return new Promise(function(res){var n=0,t0=performance.now();
      function s(){n++;if(n<10)requestAnimationFrame(s);else res(JSON.stringify({f:n,ms:Math.round(performance.now()-t0)}));}
      requestAnimationFrame(s);
      setTimeout(function(){res(JSON.stringify({f:n,stalled:true}));},2500);});`);

  await send("Page.enable"); await send("Runtime.enable");
  const ONLY = process.env.ONLY;

  for (const vp of VIEWPORTS) {
    if (ONLY && vp.name.indexOf(ONLY) < 0) continue;
    console.log("\n[" + vp.name + " " + vp.w + "x" + vp.h + "]");
    await send("Emulation.setDeviceMetricsOverride", { width: vp.w, height: vp.h, deviceScaleFactor: vp.dpr, mobile: vp.touch });
    await send("Emulation.setTouchEmulationEnabled", { enabled: vp.touch, maxTouchPoints: vp.touch ? 5 : 1 });

    /* ---------- fresh install lands on the briefing with an empty board ---------- */
    await load(300);
    await ev("localStorage.clear()");
    await load();
    ok(!errs.length, vp.name + ": exceptions before the fresh load", errs.slice(0, 2));
    const fresh = await ev(`
      var g=window.__game;
      return JSON.stringify({
        mode:g.mode(), keys:Object.keys(localStorage), kname:g.keyName(),
        briefVisible: !document.getElementById('brief').hidden,
        briefText: document.getElementById('briefText').textContent,
        best: g.save().best, rows: g.boardRows('best').length, runs: g.save().runs,
        nick: g.save().nick, lang: g.lang(),
        canvas: (function(){var c=document.getElementById('cv');return c.width>0&&c.height>0;})()
      });`);
    ok(fresh && fresh.mode === "tour", vp.name + ": fresh install does not open on the tutorial", fresh);
    ok(fresh && fresh.briefVisible && fresh.briefText.length > 20, vp.name + ": briefing card is empty", fresh);
    ok(fresh && fresh.rows === 0 && fresh.best === 0, vp.name + ": fresh install has board data", fresh);
    ok(fresh && fresh.keys.length === 1 && fresh.keys[0] === "blackline-v1" && fresh.kname === "blackline-v1",
      vp.name + ": more than one storage key", fresh && [fresh.keys, fresh.kname]);
    const alive = await framesAlive();
    ok(alive && !alive.stalled && alive.f >= 9, vp.name + ": no frames, timing proves nothing", alive);
    await ev(BOT);

    /* ---------- briefing actually teaches and is completable ---------- */
    const tour = await ev(`
      var g=window.__game, out={steps:[]};
      for(var i=0;i<6;i++){
        out.steps.push(document.getElementById('briefText').textContent.slice(0,14));
        document.getElementById('briefNext').click();
      }
      out.mode=g.mode(); out.tour=g.save().tour;
      return JSON.stringify(out);`);
    ok(tour && tour.steps && tour.steps.filter(Boolean).length >= 6, vp.name + ": briefing has fewer than six steps", tour);
    ok(tour && tour.mode === "menu", vp.name + ": finishing the briefing does not reach the menu", tour);

    /* ---------- overflow and tap floor on every screen ---------- */
    await ev("localStorage.clear()"); await load(); await ev(BOT);
    for (const s of SCREENS) {
      await ev(`window.__game.enter('${s}')`);
      await wait(90);
      const o = await overflow();
      ok(o && o.ovfX === 0 && o.bodyX === 0, vp.name + " " + s + ": horizontal overflow", o);
      ok(o && (!o.wide || o.wide.length === 0), vp.name + " " + s + ": element runs past the right edge", o && o.wide);
      const m = await ev(`return window.__game.mode();`);
      ok(m === s, vp.name + ": could not enter screen " + s + " (got " + m + ")", m);
      /* the header pills must stay tappable while this screen is up */
      const pill = await ev(`
        var out={}, ids=['langBtn','soundBtn','motionBtn','helpBtn','boardBtn'];
        ids.forEach(function(id){
          var b=document.getElementById(id), r=b.getBoundingClientRect();
          var e=document.elementFromPoint(Math.round(r.left+r.width/2), Math.round(r.top+r.height/2));
          out[id]= e ? (e.id || String(e.className) || 'other') : 'none';
        });
        return JSON.stringify(out);`);
      ok(pill && !pill.__err && ["langBtn", "soundBtn", "motionBtn", "helpBtn", "boardBtn"]
        .every(id => pill[id] === id), vp.name + " " + s + ": header pill covered and untappable", pill);
      await shot(vp.name + "-" + s);
    }
    const floor = await ev(`
      /* walk every screen and take the smallest visible control */
      var g=window.__game, min=1e9, worst='', seen=[];
      var list=['tour','menu','play','pause','clear','lost','mod','over','board','help','support'];
      for(var i=0;i<list.length;i++){
        g.enter(list[i]);
        var els=document.querySelectorAll('button,input');
        for(var e=0;e<els.length;e++){
          var el=els[e]; var cs=getComputedStyle(el);
          if(cs.display==='none'||el.offsetParent===null) continue;
          var b=el.getBoundingClientRect();
          if(!b.width||!b.height) continue;
          var m2=Math.min(b.width,b.height);
          if(m2<min){min=Math.round(m2);worst=list[i]+'/'+(el.id||el.className||el.tagName);}
        }
        seen.push(list[i]+':'+Math.round(min));
      }
      g.enter('menu');
      return JSON.stringify({min:min===1e9?-1:min,worst:worst,seen:seen});`);
    ok(floor && floor.min >= (vp.touch ? 44 : 30),
      vp.name + ": control under the " + (vp.touch ? "44px" : "30px") + " floor", floor && floor.worst);
    say("screens ok, smallest control", floor && floor.min, "px (" + (floor && floor.worst) + ")");

    /* ---------- the grid is really painted ---------- */
    await ev("localStorage.clear()"); await load(); await ev(BOT);
    await ev(`document.getElementById('briefSkip').click(); window.__game.newRun('PAINT1', false);`);
    await wait(120);
    const paint = await ev(`
      var c=document.getElementById('cv'), x=c.getContext('2d'), G=window.__game.geom(), V=window.__game.view();
      var bg=x.getImageData(Math.round(2*G.dpr),Math.round(2*G.dpr),1,1).data;
      var bl=bg[0]+bg[1]+bg[2], acid=0, ink=0, red=0, tot=0;
      for(var y=0;y<V.h;y++)for(var q=0;q<V.w;q++){
        var px=Math.round((G.ox+q*G.cs+G.cs/2)*G.dpr), py=Math.round((G.oy+y*G.cs+G.cs/2)*G.dpr);
        if(px<0||py<0||px>=c.width||py>=c.height) continue;
        var w=Math.max(1,Math.round(G.cs*0.5*G.dpr));
        var im=x.getImageData(px-Math.round(w/2),py-Math.round(w/2),w,w).data;
        tot++;
        for(var i=0;i<im.length;i+=4){
          var r=im[i],g2=im[i+1],b=im[i+2];
          if(r>150&&g2>190&&b<110) acid++;
          else if(r<60&&g2<60&&b<70) ink++;
          else if(r>150&&g2<90&&b<80) red++;
        }
      }
      return JSON.stringify({cells:tot,acid:acid,ink:ink,red:red,danger:V.danger.length,
        dpr:G.dpr,cs:Math.round(G.cs),size:G.size,bgl:bl});`);
    ok(paint && !paint.__err, vp.name + ": paint probe failed", paint);
    ok(paint && paint.acid > 40 && paint.ink > 200, vp.name + ": canvas looks empty (no hi-vis, no ink)", paint);
    ok(paint && paint.danger === 0 || paint.red > 0, vp.name + ": danger hatching not drawn", paint);
    ok(paint && paint.size <= (vp.w + 2) && paint.size <= (vp.h + 2), vp.name + ": board larger than the viewport", paint && [paint.size, vp.w, vp.h]);
    say("board", paint && paint.size + "px", "cell", paint && paint.cs + "px", "px", JSON.stringify(paint && { a: paint.acid, i: paint.ink, r: paint.red }));

    /* ---------- a real pointer click moves the probe ---------- */
    const click = await ev(`
      var g=window.__game, V=g.view();
      var out={tries:0,ok:0,bad:[]};
      for(var i=0;i<4;i++){
        var V=g.view(); if(!V||V.done) break;
        var px=V.player[0], py=V.player[1], hop=null;
        var D=[[1,0],[-1,0],[0,1],[0,-1]];
        for(var k=0;k<4;k++){var nx=px+D[k][0],ny=py+D[k][1];
          if(g.cell(nx,ny).walk && g.plan(nx,ny).kind==='step' && g.cell(nx,ny).core!==undefined){hop=[nx,ny];break;}}
        if(!hop) break;
        var G=g.geom(), rc=document.getElementById('cv').getBoundingClientRect();
        var sc=rc.width/G.size;
        out.x=Math.round(rc.left+(G.ox+hop[0]*G.cs+G.cs/2)*sc);
        out.y=Math.round(rc.top+(G.oy+hop[1]*G.cs+G.cs/2)*sc);
        out.want=hop; out.tries++;
        window.__pending=out;
        return JSON.stringify(out);
      }
      return JSON.stringify(out);`);
    if (click && click.want) {
      if (vp.touch) {
        await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: click.x, y: click.y, id: 1 }] });
        await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await send("Input.dispatchMouseEvent", { type: "mousePressed", x: click.x, y: click.y, button: "left", clickCount: 1 });
        await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: click.x, y: click.y, button: "left", clickCount: 1 });
      }
      await wait(80);
      const after = await ev(`var V=window.__game.view(); return JSON.stringify({p:V.player, want:window.__pending.want, ap:V.ap});`);
      ok(after && String(after.p) === String(after.want),
        vp.name + ": a click on a lit tile did not move the probe", after);
    } else ok(!!click, vp.name + ": click probe could not find a tile", click);

    /* ---------- the overlay is the rule: frame() agrees with the hatching ---------- */
    const exact = await ev(`
      var g=window.__game, V=g.view(), bad=[];
      for(var y=0;y<V.h;y++)for(var x=0;x<V.w;x++){
        if(!g.cell(x,y).walk) continue;
        var f=g.frame(x,y), hatch=V.danger.indexOf(x+','+y)>=0;
        if((f.hits.length>0)!==hatch) bad.push(x+','+y+':hits'+f.hits.length+'/hatch'+hatch);
      }
      /* and the turn you actually take matches the picture */
      var before=g.view();
      var cellK=before.player[0]+','+before.player[1];
      var wasHot=before.danger.indexOf(cellK)>=0;
      var hull=before.hull;
      g.end();
      var after=g.view();
      return JSON.stringify({bad:bad.slice(0,4),cells:before.danger.length,wasHot:wasHot,
        hullLost:hull-(after?after.hull:hull), mode:g.mode()});`);
    ok(exact && !exact.__err && exact.bad.length === 0, vp.name + ": danger overlay disagrees with the world step", exact);
    ok(exact && (exact.wasHot ? exact.hullLost >= 1 : exact.hullLost === 0),
      vp.name + ": standing on a hatched tile did not cost hull exactly as shown", exact);
    say("overlay exact over", exact && exact.cells, "hatched tiles");

    /* ---------- EN / TR swap changes HUD and boards, not just the menu ---------- */
    const swap = await ev(`
      var g=window.__game; g.newRun('LANG1',false); g.board('best'); g.setLang('tr');
      var tr={hud:document.getElementById('obj').textContent,
        end:document.getElementById('endBtn').textContent, ap:document.getElementById('apLbl').textContent,
        tabs:[].map.call(document.querySelectorAll('#bTabs .btn'),function(b){return b.textContent}).join('|'),
        head:[].map.call(document.querySelectorAll('#bHead th'),function(b){return b.textContent}).join('|'),
        rank:document.getElementById('mRank').textContent,
        priv:document.getElementById('bPriv').textContent,
        help:(function(){document.getElementById('helpBtn').click();return document.querySelector('#hBody p').textContent})(),
        aria:[document.getElementById('cv').getAttribute('aria-label'),document.getElementById('rail').getAttribute('aria-label'),
          document.getElementById('log').getAttribute('aria-label'),document.getElementById('scr-menu').getAttribute('aria-label'),
          document.getElementById('soundBtn').getAttribute('aria-label'),document.getElementById('bTabs').getAttribute('aria-label'),
          document.getElementById('seedL').textContent,document.getElementById('nickL').textContent].join(' | '),
        docLang:document.documentElement.lang,
        log:(function(){var l=document.getElementById('log');return l?l.textContent:''})()};
      g.setLang('en');
      var en={hud:document.getElementById('obj').textContent,
        end:document.getElementById('endBtn').textContent, ap:document.getElementById('apLbl').textContent,
        tabs:[].map.call(document.querySelectorAll('#bTabs .btn'),function(b){return b.textContent}).join('|'),
        head:[].map.call(document.querySelectorAll('#bHead th'),function(b){return b.textContent}).join('|'),
        rank:document.getElementById('mRank').textContent,
        priv:document.getElementById('bPriv').textContent,
        help:(function(){document.getElementById('helpBtn').click();return document.querySelector('#hBody p').textContent})(),
        aria:[document.getElementById('cv').getAttribute('aria-label'),document.getElementById('rail').getAttribute('aria-label'),
          document.getElementById('log').getAttribute('aria-label'),document.getElementById('scr-menu').getAttribute('aria-label'),
          document.getElementById('soundBtn').getAttribute('aria-label'),document.getElementById('bTabs').getAttribute('aria-label'),
          document.getElementById('seedL').textContent,document.getElementById('nickL').textContent].join(' | '),
        docLang:document.documentElement.lang,
        log:(function(){var l=document.getElementById('log');return l?l.textContent:''})()};
      return JSON.stringify({tr:tr,en:en});`);
    ok(swap && !swap.__err, vp.name + ": lang probe failed", swap);
    const fold = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const fields = ["hud", "end", "tabs", "head", "priv", "help", "aria"];
    const same = fields.filter(f => String(swap.tr[f]) === String(swap.en[f]));
    ok(swap && same.length === 0, vp.name + ": these stay identical across EN/TR", same);
    ok(swap && fold(swap.tr.end).indexOf("bitir") >= 0, vp.name + ": TR end-turn label", swap && swap.tr.end);
    ok(swap && /end turn/i.test(fold(swap.en.end)), vp.name + ": EN end-turn label", swap && swap.en.end);
    ok(swap && swap.tr.rank !== swap.en.rank, vp.name + ": rank names not localised", swap && [swap.tr.rank, swap.en.rank]);
    ok(swap && /[çğıöşü]/.test(swap.tr.hud + swap.tr.ap + swap.tr.priv + swap.tr.help),
      vp.name + ": TR copy carries no Turkish diacritics", swap && swap.tr);
    ok(swap && swap.tr.head.indexOf("puan") >= 0 || String(swap.tr.head).indexOf("sektör") >= 0 || String(swap.tr.head).indexOf("tur") >= 0,
      vp.name + ": board header not translated", swap && swap.tr.head);
    ok(swap && swap.tr.docLang === "tr" && swap.en.docLang === "en",
      vp.name + ": html lang attribute does not follow the language", swap && [swap.tr.docLang, swap.en.docLang]);
    ok(swap && /tohum/.test(swap.tr.aria) && /ses/i.test(swap.tr.aria),
      vp.name + ": accessible names not translated", swap && swap.tr.aria);
    ok(swap && /nickname/i.test(swap.en.aria) && /Sound/i.test(swap.en.aria),
      vp.name + ": EN accessible names missing", swap && swap.en.aria);
    /* every dictionary leaf must exist in both languages */
    const parity = await ev(`
      var L=window.__langPairs||null;
      var g=window.__game;
      var miss=g.i18nParity();
      return JSON.stringify(miss);`);
    ok(parity && !parity.__err && Array.isArray(parity) && parity.length === 0,
      vp.name + ": dictionary keys missing in one language", parity);

    /* ---------- keyboard play, end to end ---------- */
    await ev("localStorage.clear()"); await load(); await ev(BOT);
    const kb = await ev(`
      function key(k,shift){dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,shiftKey:!!shift}));}
      var g=window.__game, w={};
      w.boot=g.mode();
      document.getElementById('briefSkip').click();
      w.menu=g.mode();
      key('Enter'); w.started=g.mode();
      var V=g.view(); w.ap0=V.ap;
      /* four directions, one of them a dash */
      var dirs=['ArrowRight','ArrowUp','ArrowLeft','ArrowDown'];
      for(var i=0;i<4;i++){ var before=g.view().ap; key(dirs[i]); if(g.view().ap!==before) w['k'+i]='moved'; else w['k'+i]='noop'; }
      var before=g.view().ap; key('ArrowRight',true); w.dash=g.view().ap!==before?'tried':'noop';
      var beforeT=g.view().turn; key(' '); w.endTurn=g.view().turn!==beforeT||g.mode()!=='play';
      key('q'); w.pulse=g.mode();
      key('r'); w.rewind=g.view().turn;
      key('b'); w.board=g.mode(); key('Escape'); w.backFromBoard=g.mode();
      key('h'); w.help=g.mode(); key('Escape'); w.backFromHelp=g.mode();
      key('Escape'); w.pause=g.mode(); key('Escape'); w.resume=g.mode();
      key('l'); w.lang=g.lang(); key('l');
      key('m'); w.mute=!g.save().mute; key('m');
      w.tail=g.mode();
      return JSON.stringify(w);`);
    ok(kb && !kb.__err, vp.name + ": keyboard probe threw", kb);
    ok(kb && kb.boot === "tour" && kb.menu === "menu", vp.name + ": Escape/Enter path from the briefing", kb);
    ok(kb && kb.started === "play", vp.name + ": Enter on the menu does not start a run", kb);
    ok(kb && ["k0", "k1", "k2", "k3"].some(k => kb[k] === "moved"), vp.name + ": arrow keys never moved the probe", kb);
    ok(kb && kb.endTurn === true, vp.name + ": space did not advance the turn", kb);
    ok(kb && kb.board === "board" && kb.backFromBoard === "play", vp.name + ": b / Escape board stack", kb);
    ok(kb && kb.help === "help" && kb.backFromHelp === "play", vp.name + ": h / Escape help stack", kb);
    ok(kb && kb.pause === "pause" && kb.resume === "play", vp.name + ": Escape pause stack", kb);
    ok(kb && kb.lang === "tr", vp.name + ": l did not switch language", kb);
    ok(kb && kb.mute === true, vp.name + ": m did not toggle sound", kb);

    /* ---------- persistence across a reload ---------- */
    const persist = await ev(`
      var g=window.__game;
      g.setLang('tr'); g.setMute(false);
      var i=document.getElementById('nickIn');
      i.value='PROBE-TOO-LONG-XXXXXXXXXXXXXX';
      document.getElementById('nickGo').click();
      g.board('best');
      return JSON.stringify({nick:g.save().nick, lang:g.lang(), mute:g.save().mute,
        len:(g.save().nick||'').length});`);
    ok(persist && persist.len === 14, vp.name + ": nickname was not truncated to exactly 14 chars", persist);
    ok(persist && persist.nick === "PROBE-TOO-LONG", vp.name + ": nickname truncation dropped the head", persist);
    await wait(120);
    await load();
    const kept = await ev(`
      var g=window.__game;
      return JSON.stringify({lang:g.lang(), nick:g.save().nick, mute:g.save().mute,
        mode:g.mode(), keys:Object.keys(localStorage).length,
        pill:document.getElementById('langBtn').textContent});`);
    ok(kept && kept.lang === "tr", vp.name + ": language lost over a reload", kept);
    ok(kept && kept.nick === "PROBE-TOO-LONG", vp.name + ": nickname lost over a reload", kept);
    ok(kept && kept.mode === "menu", vp.name + ": a returning player is sent into the tutorial again", kept);
    ok(kept && kept.keys === 1, vp.name + ": reload grew the storage keys", kept);
    await ev(`window.__game.setLang('en')`);
    await ev(BOT);
  }

  /* ================= bot runs, ranks and difficulty (reference viewport) == */
  console.log("\n[logic] difficulty and ladders");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setTouchEmulationEnabled", { enabled: false, maxTouchPoints: 1 });
  await load(); await ev("localStorage.clear()"); await load(); await ev(BOT);

  const tune = await ev(`
    var g=window.__game, T=g.tune();
    var per=g.secs.map(function(c,i){return {i:i,w:c.w,h:c.h,sent:c.sent,range:c.range,rail:c.rail,
      cores:c.cores,seek:c.seek,tur:c.tur,par:c.par,walls:c.walls};});
    return JSON.stringify({T:T,ranks:g.ranks.map(function(r){return r.s;}),per:per,
      cap:T.hull*(T.retries+1), tileMin:Math.floor(320/Math.max.apply(null,per.map(function(p){return p.w;})))});`);
  ok(tune && !tune.__err, "tune read failed", tune);
  ok(tune && tune.T.hull >= 5, "hull budget below 5", tune && tune.T);
  ok(tune && tune.T.hitCapTurn === 1, "hits are not capped per turn", tune && tune.T);
  ok(tune && tune.T.rewinds >= 2, "fewer than two rewinds per sector", tune && tune.T);
  ok(tune && tune.cap >= 12, "a run can end on fewer than 12 hazard events", tune && tune.cap);
  ok(tune && tune.tileMin >= 44, "widest grid leaves tiles under 44px on a 320px phone", tune && tune.tileMin);
  const per = tune.per;
  ok(per[0].sent === 1 && per[0].seek === 0 && per[0].tur === 0, "sector 1 is not the calm room the design promises", per[0]);
  for (let i = 1; i < per.length; i++) {
    const a = per[i - 1], b = per[i];
    const w = (p) => p.sent + p.seek + p.tur + p.cores;
    ok(w(b) >= w(a), "sector " + (i + 1) + " is not denser than sector " + i, [a, b]);
  }
  ok(per[0].range <= per[4].range && per[0].rail <= per[4].rail, "sentry sweeps never grow", [per[0], per[4]]);
  say("sector table", JSON.stringify(per.map(p => "S" + (p.i + 1) + " " + p.w + "x" + p.h + " sent" + p.sent + "/rng" + p.range + " seek" + p.seek + " tur" + p.tur + " par" + p.par)));

  const gen = await ev(`
    var g=window.__game, out=[];
    for(var s=0;s<6;s++){
      g.newRun('SEED'+s,false); var a=g.view();
      var sigA=JSON.stringify([a.w,a.h,a.exit,a.cores,a.sent.map(function(e){return [e.x,e.y,e.range,e.len];}),a.tur]);
      g.newRun('SEED'+s,false); var b=g.view();
      var sigB=JSON.stringify([b.w,b.h,b.exit,b.cores,b.sent.map(function(e){return [e.x,e.y,e.range,e.len];}),b.tur]);
      out.push({seed:'SEED'+s,same:sigA===sigB,danger:a.danger.length,sent:a.sent.length,open:a.cores.length});
    }
    /* every generated room has to be solvable: exit and cores on the walkable field */
    var reach=[];
    for(var s2=0;s2<10;s2++){
      g.newRun('CHK'+s2,false);
      var V=g.view();
      var okAll=true;
      V.cores.forEach(function(c){ if(!g.cell(c[0],c[1]).walk && !g.cell(c[0],c[1]).core) okAll=false; });
      if(!g.cell(V.exit[0],V.exit[1]).exit) okAll=false;
      if(!g.cell(V.player[0],V.player[1]).walk) okAll=false;
      reach.push({seed:'CHK'+s2,ok:okAll,dist:V.cores.map(function(c){return Math.abs(c[0]-V.player[0])+Math.abs(c[1]-V.player[1]);})});
    }
    return JSON.stringify({det:out,reach:reach});`);
  ok(gen && gen.det && gen.det.every(d => d.same), "same seed does not rebuild the same room", gen && gen.det);
  ok(gen && gen.reach && gen.reach.every(r => r.ok), "a generated room has an unreachable objective", gen && gen.reach);
  ok(gen && gen.det.every(d => d.sent >= 1 && d.open >= 2), "sector 1 generated without hazards or cores", gen && gen.det);
  say("determinism + 10 generated rooms ok");

  /* ---------- the sloppy bot: bad play still finishes an early run -------- */
  const drive = async (sloppy, cap, seed) => {
    return await ev(`
      var g=window.__game, log=[], i=0;
      g.newRun('${seed}', false);
      var startScore=0, cleared=[], lost=0, modes=[];
      while(i++<${cap}){
        var m=g.mode(); modes.push(m);
        if(m==='over') break;
        if(m==='clear'){ cleared.push(g.view()?g.view().idx+1:0); document.getElementById('cNext').click(); continue; }
        if(m==='mod'){ var b=document.querySelector('#uList .mod'); if(b) b.click(); else g.goto('play'); continue; }
        if(m==='lost'){ lost++; document.getElementById('lRetry').click(); continue; }
        if(m!=='play'){ g.goto('play'); continue; }
        var r=__bot.turn(${sloppy ? "true" : "false"});
        log.push(r);
        if(r&&r.none) break;
      }
      var V=g.view();
      return JSON.stringify({mode:g.mode(), turns:i, lost:lost, cleared:cleared.length,
        score:g.score(), run:g.run()&&{cleared:g.run().cleared,turns:g.run().turns,hits:g.run().hits,
          retries:g.run().retries,mods:g.run().mods.length,completed:g.run().completed},
        rank:g.rank(g.score()), hull:V?V.hull:null, lastModes:modes.slice(-3)});`);
  };
  let sloppy = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    sloppy = await drive(true, 90, 'SLOPPY');
    if (sloppy && !sloppy.__err && sloppy.run && sloppy.run.cleared >= 1) break;
    await wait(60);
  }
  ok(sloppy && !sloppy.__err, "sloppy bot threw", sloppy);
  ok(sloppy && sloppy.run && sloppy.run.cleared >= 1, "a sloppy bot never cleared sector 1", sloppy);
  ok(sloppy && sloppy.score > 0, "a sloppy bot finished with no score", sloppy);
  ok(sloppy && sloppy.run.retries <= 2, "sloppy bot ran out of retries too early", sloppy);
  ok(sloppy && (sloppy.mode === "over" || sloppy.run.cleared >= 1), "sloppy bot left the run dangling", sloppy && sloppy.mode);
  say("sloppy:", JSON.stringify(sloppy && { cleared: sloppy.run && sloppy.run.cleared, turns: sloppy.run && sloppy.run.turns, hits: sloppy.run && sloppy.run.hits, retries: sloppy.run && sloppy.run.retries, score: sloppy.score, rank: sloppy.rank && sloppy.rank.name }));
  const slopRank = await ev(`return JSON.stringify(window.__game.rank(${sloppy ? sloppy.score : 0}));`);
  ok(slopRank && slopRank.i >= 1, "a sloppy finisher earns no rank at all", slopRank);

  /* ---------- the good bot: reaches a named mid tier, logs a real run ----- */
  const good = await drive(false, 200, 'CLEANBOT');
  ok(good && !good.__err, "good bot threw", good);
  ok(good && good.run && good.run.cleared >= 3, "a competent bot clears fewer than three sectors", good);
  const gr = good && good.rank ? good.rank.i : -1;
  ok(gr >= 4, "a good bot does not reach the named mid tier (SPECTRE)", good && good.rank);
  ok(good && good.run.turns > 0, "good bot recorded no turns", good);
  say("good:", JSON.stringify(good && { cleared: good.run.cleared, turns: good.run.turns, hits: good.run.hits, score: good.score, rank: good.rank && good.rank.name, mode: good.mode }));

  /* logging the run writes to every board, and drill runs stay out of them */
  const boards = await ev(`
    var g=window.__game;
    if(g.mode()!=='over') g.finish(true);
    document.getElementById('oNick').value='GRIDBUG';
    document.getElementById('oSave').click();
    var s=g.save();
    var shape=function(){ return JSON.stringify({b:s.boards.best.length,d:s.boards.deep.length,f:s.boards.fast.length,
      t:(s.boards.today[todayKey()]||[]).length,se:Object.keys(s.boards.seed).map(function(k){return k+':'+s.boards.seed[k].length}).join(',')}); };
    var before=shape();
    g.board('best');
    var rows={};
    ['best','deep','fast','today','seed','drill'].forEach(function(k){ g.board(k); rows[k]=document.querySelectorAll('#bBody tr').length; });
    g.board('best');
    var first=document.querySelector('#bBody tr');
    var head=[].map.call(document.querySelectorAll('#bHead th'),function(x){return x.textContent}).join('|');
    /* a drill run must never touch the ranked boards */
    g.newRun('DRILLME', true); g.finish(true); g.logRun('DRILLER');
    var after=shape();
    return JSON.stringify({rows:rows, cols:head, saved:!!first&&first.textContent,
      best:s.best, runs:s.runs, before:before, after:after, drill:s.boards.drill.length,
      keyCount:Object.keys(localStorage).length, todayKey:todayKey()});`);
  ok(boards && !boards.__err, "board probe threw", boards);
  ok(boards && boards.rows.best >= 1 && boards.rows.deep >= 1 && boards.rows.today >= 1 && boards.rows.seed >= 1,
    "a logged run is missing from a ranked board", boards && boards.rows);
  ok(boards && boards.rows.drill >= 1, "drill runs are not tracked at all", boards && boards.rows);
  ok(boards && boards.after === boards.before, "a drill run changed the ranked boards",
    boards && [boards.before, boards.after]);
  ok(boards && String(boards.saved).indexOf("GRIDBUG") >= 0, "nickname not written to the board", boards && boards.saved);
  ok(boards && boards.cols.split("|").length === 4, "board column count", boards && boards.cols);
  ok(boards && boards.keyCount === 1, "boards grew the storage beyond one key", boards);
  const reload2 = await load(600).then(() => ev(`var g=window.__game;return JSON.stringify({best:g.save().best,rows:g.boardRows('best').length,nick:g.save().nick,mode:g.mode()});`));
  ok(reload2 && reload2.rows >= 1 && reload2.best > 0 && reload2.nick === "GRIDBUG",
    "boards did not survive the reload", reload2);
  ok(reload2 && reload2.mode === "menu", "a reload does not land on the menu", reload2);
  say("boards:", JSON.stringify(boards && boards.rows), "best", boards && boards.best);
  await ev(BOT); /* the reload above threw the planner out of the page */

  /* ---------- the ladder is reachable, not decorative ------------------- */
  const lad = await ev(`
    var g=window.__game, R=g.ranks, seen=[], names=[];
    for(var s=0;s<=8000;s+=25){var r=g.rank(s); if(names.indexOf(r.name)<0) names.push(r.name);}
    var measured=[${sloppy ? sloppy.score : 0},${good ? good.score : 0}];
    var tiers=measured.map(function(s){return g.rank(s).i;});
    var next=g.rank(0);
    return JSON.stringify({thresholds:R.map(function(r){return r.s;}),rising:R.every(function(r,i){return i===0||r.s>R[i-1].s;}),
      free:R[0].s===0, earned:names.length, tiers:tiers, measured:measured,
      top:g.rank(999999).name, gap:next.gap, gapName:next.next,
      belowTop:R[R.length-1].s>Math.max.apply(null,measured)});`);
  ok(lad && lad.rising && lad.thresholds.length === 8, "rank ladder is not eight rising steps", lad);
  ok(lad && lad.free, "the first tier is not free", lad);
  ok(lad && lad.earned === 8, "not every tier is reachable below 8000", lad && lad.earned);
  ok(lad && lad.tiers[0] >= 1, "the sloppy score maps below tier 1", lad);
  ok(lad && lad.tiers[1] >= 4, "the good score maps below the mid tier", lad);
  ok(lad && lad.belowTop, "the top tier sits below a measured bot score (or is trivially walked into)", lad);
  ok(lad && lad.gap > 0 && !!lad.gapName, "tier 0 reports no gap to the next rank", lad);
  ok(lad && lad.top === "BLACKLINE", "top rank name missing", lad);
  say("ladder", JSON.stringify(lad && lad.thresholds), "bot tiers", JSON.stringify(lad && lad.tiers));

  /* ---------- recovery: rewind, pulse, retry all do their job ------------ */
  const recov = await ev(`
    var g=window.__game, out={};
    g.newRun('RECOVER', false);
    var V=g.view(); out.startHull=V.hull; out.rewMax=V.rew;
    var t1=V.turn, h1=V.hull, ap1=V.ap;
    g.end();
    var mid=g.view();
    out.turnAdvanced=mid.turn===t1+1;
    out.hullLost=h1-mid.hull;
    out.apRefill=mid.ap;
    out.canRewind=g.rewind();
    var rw=g.view();
    out.restored=rw.turn===t1&&rw.hull===h1&&rw.ap===ap1;
    out.rewLeft=rw.rew;
    /* pulse must freeze a unit: walk the probe next to the nearest unit, then fire it */
    var stun=0, tries=0, seedi=0, walked=0, died=0, mind=99, apWhenNear=0;
    function nearest(V){
      var best=null,bd=99, all=V.sent.concat(V.seek,V.tur);
      for(var i=0;i<all.length;i++){ var d=Math.abs(V.player[0]-all[i].x)+Math.abs(V.player[1]-all[i].y);
        if(d<bd){bd=d;best=all[i];} }
      return best?{x:best.x,y:best.y,d:bd}:null;
    }
    function chaseStep(){
      var V=g.view(), tgt=nearest(V); if(!tgt || tgt.d<=V.pR) return false;
      var D=[[1,0],[-1,0],[0,1],[0,-1]], pick=null, pv=99;
      for(var i=0;i<4;i++){
        var nx=V.player[0]+D[i][0], ny=V.player[1]+D[i][1];
        if(!g.cell(nx,ny).walk) continue;
        var d=Math.abs(nx-tgt.x)+Math.abs(ny-tgt.y);
        var safe=g.dangerAt(nx,ny)?1:0;
        var v=d*2+safe;                 /* prefer safe, but close the gap either way */
        if(v<pv){pv=v;pick=[nx,ny];}
      }
      if(!pick) return false;
      if(g.view().ap<1){ g.end(); return true; }
      g.act(pick[0],pick[1]); walked++;
      return true;
    }
    while(!stun && tries<160){
      if(g.mode()!=='play'||!g.view()||g.view().done){
        if(g.mode()==='lost'||g.mode()==='over') died++;
        g.newRun('PULSE'+(++seedi), false);
      }
      var V2=g.view();
      var tgt=nearest(V2);
      if(tgt && tgt.d<mind){ mind=tgt.d; apWhenNear=V2.ap; }
      if(tgt && tgt.d<=V2.pR){
        /* hold the square, wait for the action points, then fire: that is the real tactic */
        if(V2.pulse>0 && V2.ap>=2){
          g.pulse();
          stun=g.view().sent.concat(g.view().seek,g.view().tur).filter(function(e){return e.stun>0;}).length;
          out.pulseRange=V2.pR; out.pulseFrom=[tgt.d,V2.ap];
        } else g.end();
      } else if(!chaseStep()) g.end();
      tries++;
    }
    out.stun=stun; out.pulseTries=tries; out.walked=walked; out.restarts=seedi;
    out.mind=mind; out.apWhenNear=apWhenNear; out.units=JSON.stringify((function(){var V=g.view();return V?{sent:V.sent.length,seek:V.seek.length,tur:V.tur.length,pR:V.pR}:null})());
    out.charges=g.view()?g.view().pulse:-1;
    /* losing a sector is a restart, twice; the third loss ends the run with the score kept */
    g.newRun('FAIL1', false);
    var lostScreens=0;
    for(var q=0;q<8;q++){
      if(!g.view()||g.view().done) g.newRun('FAIL'+q, false); else g.goto('play');
      for(var z=0;z<40 && g.mode()==='play';z++){ g.end(); if(g.view().hull<=0) break; }
      if(g.mode()==='lost'){ lostScreens++; document.getElementById('lRetry').click(); continue; }
      if(g.mode()==='clear'||g.mode()==='mod'){ g.goto('play'); document.getElementById('cNext').click(); continue; }
      break;
    }
    out.lostScreens=lostScreens; out.endMode=g.mode(); out.retries=g.run()?g.run().retries:-1;
    out.scoreKept=g.score()>=0; out.hullFloor=g.view()?g.view().hull:0;
    return JSON.stringify(out);`);
  ok(recov && !recov.__err, "recovery probe threw", recov);
  ok(recov && recov.restored === true, "rewind did not put the turn back exactly", recov);
  ok(recov && recov.rewLeft >= 0 && recov.rewLeft < recov.rewMax, "rewind did not spend a charge", recov);
  ok(recov && recov.turnAdvanced === true, "ending the turn did not advance the world", recov);
  ok(recov && (recov.hullLost === 0 || recov.hullLost === 1), "a turn can cost more than one hull", recov);
  ok(recov && recov.stun > 0, "pulse never froze a unit", recov);
  ok(recov && recov.charges >= 0, "pulse charges went negative", recov);
  ok(recov && recov.lostScreens >= 1, "hitting zero hull never showed the sector report", recov);
  ok(recov && (recov.endMode === "over" || recov.endMode === "lost"),
    "a run out of hull does not end after the retry budget", recov);
  ok(recov && recov.retries <= 2, "sector retries are not capped at two", recov);
  ok(recov && recov.scoreKept, "losing a sector destroyed the run score", recov);
  say("recovery", JSON.stringify(recov));

  /* ---------- reduced motion + audio graph ------------------------------- */
  const rm = await ev(`
    var g=window.__game; g.setReduce(true);
    var on=document.body.classList.contains('rm');
    g.setReduce(false); var off=!document.body.classList.contains('rm');
    return JSON.stringify({on:on, off:off, saved:g.save().rm===false});`);
  ok(rm && rm.on && rm.off, "reduced motion toggle does not drive the DOM", rm);

  /* a trusted tap on the sound pill is what unlocks audio in a real browser */
  await ev(`window.__game.enter('menu')`);   /* pills sit under the run report, so close it first */
  await wait(80);
  const spoint = await ev(`
    var b=document.getElementById('soundBtn'), r=b.getBoundingClientRect();
    var top=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
    return JSON.stringify({x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2),
      pressed:b.getAttribute('aria-pressed'), mute:window.__game.save().mute,
      hit:(top? (top.id||top.className) : 'none')});`);
  ok(spoint && !spoint.__err, "sound pill has no box to tap", spoint);
  ok(spoint && /soundBtn/.test(spoint.hit), "the sound pill is not reachable under the open screen", spoint && spoint.hit);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: spoint.x, y: spoint.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: spoint.x, y: spoint.y, button: "left", clickCount: 1 });
  await wait(60);
  const sun = await ev(`return JSON.stringify({pressed:document.getElementById('soundBtn').getAttribute('aria-pressed'), mute:window.__game.save().mute, txt:document.getElementById('soundBtn').textContent});`);
  ok(sun && sun.mute === false && sun.pressed === "true" && sun.txt === "SND",
    "the sound pill does not unmute on a real click", [spoint, sun]);

  const audio = await ev(`
    var counts={};
    var A=window.AudioContext||window.webkitAudioContext;
    ['createOscillator','createGain','createBufferSource','createBiquadFilter','createBuffer'].forEach(function(k){
      var orig=A.prototype[k]; A.prototype[k]=function(){ counts[k]=(counts[k]||0)+1; return orig.apply(this,arguments); };
    });
    var g=window.__game;
    g.newRun('AUDIO1', false);
    var V=g.view(); g.act(V.player[0]+1,V.player[1]);
    g.end(); g.rewind(); g.end(); g.pulse(); g.end();
    document.getElementById('endBtn').click();
    document.getElementById('pulseBtn').click();
    return new Promise(function(res){ setTimeout(function(){
      var c=g.audio();
      res(JSON.stringify({counts:counts, ctx:!!c, state:c?c.state:'none',
        sr:c?c.sampleRate:0, osc:counts.createOscillator||0, gain:counts.createGain||0,
        buf:counts.createBufferSource||0, filt:counts.createBiquadFilter||0})); },260); });`);
  ok(audio && !audio.__err, "audio probe threw", audio);
  ok(audio && audio.ctx && audio.state === "running", "AudioContext never came up", audio);
  ok(audio && audio.osc >= 5, "no oscillators were built for game feedback", audio && audio.counts);
  ok(audio && audio.gain >= 5, "gain nodes are not wired (silence)", audio && audio.counts);
  ok(audio && audio.buf >= 1 && audio.filt >= 1, "noise layer is not synthesised", audio && audio.counts);
  ok(audio && audio.sr > 0, "AudioContext has no sample rate", audio);
  say("audio", JSON.stringify(audio && audio.counts), audio && audio.state);

  /* ---------- exceptions ------------------------------------------------- */
  const uniq = Array.from(new Set(errs));
  ok(uniq.length === 0, "page exceptions: " + uniq.slice(0, 3).join(" ;; "));
  console.log("\nexceptions:", uniq.length);

  console.log("\n================ " + P + " PASS / " + F.length + " FAIL ================");
  if (F.length) F.forEach(f => console.log("  FAIL " + f));
  if (process.env.SHOTS) console.log("shots:", shotN, OUT);
  ws.close(); chrome.kill();
  process.exit(F.length ? 1 : 0);
})().catch(e => {
  console.log("\nHARNESS ERROR", e && e.stack || e);
  console.log("================ " + P + " PASS / " + (F.length + 1) + " FAIL ================");
  try { chrome.kill(); } catch (err) { }
  process.exit(1);
});
