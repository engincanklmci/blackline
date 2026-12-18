/* BLACKLINE support ekranının gerçek kanıtı: menüde buton var, ekran açılıyor, menü kapanıyor,
   itch.io'ya giden bağlantı yalnızca href'de, iki dilde de dolu ve farklı, açıkken dil değişince
   yeniden boyanıyor, dört viewport'ta yatay taşma sıfır, dikeyde kendi kaydırmasız sığıyor,
   dokunma hedefi >=44px, Escape/Back menüye döndürüyor, hiçbir ağ isteği yok.
   Headless Chrome + CDP, sayfa hedefine bağlanır. İddialar burada ölçülür, README'de değil. */
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const FILE = 'file://' + path.join(__dirname, '..', 'index.html');
const PORT = 9474; /* 9471/9472/9473 meşgul; bu harness tam olarak bu portu kullanır */
const OUT = process.env.OUT || path.join(os.tmpdir(), 'blsup');
const UDD = path.join(os.tmpdir(), 'blsup-chrome');
const SLUG = 'blackline';
const URL = 'https://engincanklmci.itch.io/' + SLUG;

fs.rmSync(UDD, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!fs.existsSync(CHROME)) { console.error('Chrome bulunamadı: ' + CHROME); process.exit(2); }

const chrome = cp.spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${UDD}`, '--no-first-run', '--mute-audio', 'about:blank'],
  { stdio: 'ignore' });

const wait = ms => new Promise(r => setTimeout(r, ms));
const F = [];
const ok = (c, label, extra) => { if (!c) F.push(label + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); };

(async () => {
  let url = null;
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
      const t = await r.json();
      url = t.webSocketDebuggerUrl;              /* the page endpoint; /json/version is the browser one */
      if (url) break;
    } catch (e) {}
    await wait(250);
  }
  if (!url) throw new Error('chrome başlamadı');
  const ws = new WebSocket(url);
  await new Promise(res => ws.addEventListener('open', res));

  let id = 0;
  const pending = new Map();
  const external = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (!/^(file|data|devtools|about|chrome):/.test(u)) external.push(u);
    }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}, ms = 20000) => new Promise(res => {
    const i = ++id;
    const to = setTimeout(() => { if (pending.has(i)) { pending.delete(i); res({ __timeout: true }); } }, ms);
    pending.set(i, m => { clearTimeout(to); if (m.error) console.log('CDP', method, JSON.stringify(m.error)); res(m); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', {
      expression: '(function(){try{' + expr + '}catch(e){return JSON.stringify({__err:String(e.message||e)})}})()',
      returnByValue: true, awaitPromise: true });
    if (r.__timeout) return { __err: 'evaluate timed out' };
    const inner = r.result || {};
    if (inner.exceptionDetails) return { __err: String((inner.exceptionDetails.exception || {}).description || '').split('\n')[0] };
    const v = inner.result ? inner.result.value : null;
    try { return JSON.parse(v); } catch (e) { return v; }
  };
  const shot = async name => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    if (r.result && r.result.data) fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');

  const VPS = {
    'phone-360': [360, 640, 2], 'phone-390': [390, 844, 3],
    'phone-land': [844, 390, 3], 'desktop': [1440, 900, 1],
  };
  const rows = [];

  for (const name of Object.keys(VPS)) {
    const [w, h, dpr] = VPS[name];
    const touch = dpr > 1;
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: touch });
    await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await send('Page.navigate', { url: FILE });
    await send('Page.bringToFront');
    await wait(1100);
    await ev('localStorage.clear()');
    await send('Page.navigate', { url: FILE });
    await wait(1100);
    /* cold boot lands in the briefing tour; the menu is where the control lives */
    await ev('window.__game.enter("menu")');
    await wait(120);

    const btn = await ev(`
      var b=document.getElementById('mSupport');
      if(!b) return JSON.stringify({btn:false});
      var r=b.getBoundingClientRect();
      return JSON.stringify({btn:true,label:b.textContent.trim(),w:Math.round(r.width),h:Math.round(r.height),
        inMenu:!!b.closest('#scr-menu'),
        ovfX:Math.max(0,document.documentElement.scrollWidth-window.innerWidth)});`);
    ok(btn && btn.btn, name + ': menüde Support butonu yok', btn);
    ok(btn && btn.inMenu, name + ': Support butonu menü ekranının dışında', btn);
    ok(btn && btn.h >= (touch ? 44 : 28), name + ': Support butonu dokunma hedefinin altında', btn && btn.h);
    ok(btn && btn.ovfX === 0, name + ': menüde yatay taşma', btn && btn.ovfX);
    await shot(name + '-menu');

    /* the player path: a real DOM click on the control */
    const open = await ev(`
      document.getElementById('mSupport').click();
      var s=document.getElementById('scr-support'), m=document.getElementById('scr-menu'), a=document.getElementById('sLink');
      var card=s.querySelector('.card'), cr=card.getBoundingClientRect();
      var els=s.querySelectorAll('a,button'); var min=1e9;
      for(var i=0;i<els.length;i++){ var r=els[i].getBoundingClientRect();
        if(r.width&&r.height) min=Math.min(min,Math.round(Math.min(r.width,r.height))); }
      var others=Array.prototype.filter.call(document.querySelectorAll('.scr'),function(e){return e.id!=='scr-support';});
      var dupIds=(function(){var ids={},d=[];document.querySelectorAll('[id]').forEach(function(e){
        if(ids[e.id])d.push(e.id);ids[e.id]=1;});return d;})();
      var srcBad=[];document.querySelectorAll('*').forEach(function(e){
        ['src','srcset','poster','action','data','xlink:href'].forEach(function(at){
          var v=e.getAttribute&&e.getAttribute(at);
          if(v&&/itch\\.io/i.test(v))srcBad.push(e.tagName+'['+at+'='+v+']');});
        var st=e.getAttribute&&e.getAttribute('style');
        if(st&&/itch\\.io/i.test(st))srcBad.push(e.tagName+'[style]');});
      return JSON.stringify({
        mode:window.__game.mode(),
        visible:!s.hidden && getComputedStyle(s).display!=='none',
        menuHidden:m.hidden, othersHidden:others.every(function(e){return e.hidden;}),
        title:document.getElementById('sTitle').textContent.trim(),
        body:document.getElementById('sBody').textContent.trim(),
        note:document.getElementById('sNote').textContent.trim(),
        label:document.getElementById('mSupport').textContent.trim(),
        href:a.getAttribute('href'), target:a.getAttribute('target'), rel:a.getAttribute('rel'),
        linkText:a.textContent.trim(), isAnchor:a.tagName==='A',
        aria:s.getAttribute('aria-label'),
        ovfX:Math.max(0,document.documentElement.scrollWidth-window.innerWidth),
        fits:cr.top>=-1 && cr.bottom<=window.innerHeight+1,
        top:Math.round(cr.top), bottom:Math.round(cr.bottom), vh:window.innerHeight,
        cardScrolls:s.scrollHeight>s.clientHeight+1, scrollH:s.scrollHeight, clientH:s.clientHeight,
        minTap:min===1e9?0:min, linkH:Math.round(a.getBoundingClientRect().height),
        dupIds:dupIds, srcBad:srcBad, parity:window.__game.i18nParity()
      });`);
    ok(open && !open.__err, name + ': support ekranı okunamadı', open);
    if (!open || open.__err) { rows.push({ vp: name, error: open }); continue; }

    ok(open.mode === 'support', name + ': ekran desteğe geçmedi', open.mode);
    ok(open.visible, name + ': support ekranı görünmüyor', open.visible);
    ok(open.menuHidden, name + ': support açıkken menü kapanmadı', open.menuHidden);
    ok(open.othersHidden, name + ': support başka bir ekranla aynı anda görünüyor', open.othersHidden);
    ok(open.isAnchor, name + ': itch.io bağlantısı <a> değil', open.linkText);
    ok(open.href === URL, name + ': href yanlış', open.href);
    ok(open.target === '_blank', name + ': target=_blank değil', open.target);
    ok(/noopener/.test(open.rel || '') && /noreferrer/.test(open.rel || ''), name + ': rel noopener noreferrer eksik', open.rel);
    ok(/itch\.io/i.test(open.linkText), name + ': bağlantı metninde itch.io geçmiyor', open.linkText);
    ok(open.ovfX === 0, name + ': support ekranında yatay taşma', open.ovfX);
    ok(open.fits, name + ': kart ekrandan taşıyor', [open.top, open.bottom, open.vh]);
    ok(!open.cardScrolls, name + ': ekran kendi kaydırma çubuğunu üretiyor', [open.scrollH, open.clientH]);
    ok(open.minTap >= (touch ? 44 : 28), name + ': dokunma hedefi 44px altı', open.minTap);
    ok(open.linkH >= (touch ? 44 : 28), name + ': bağlantı yüksekliği 44px altı', open.linkH);
    ok(open.body.length > 60, name + ': bağış metni boş', open.body);
    ok(!!open.title && !!open.note && !!open.aria, name + ': başlık/altnot/aria boş');
    ok(open.dupIds.length === 0, name + ': çalışırken tekrarlanan DOM id', open.dupIds);
    ok(open.srcBad.length === 0, name + ': itch.io bir kaynak niteliğinde', open.srcBad);
    ok(Array.isArray(open.parity) && open.parity.length === 0, name + ': EN/TR anahtar paritesi bozuk', open.parity);
    await shot(name + '-support-en');

    /* language switch while the screen is on: applyLang must repaint it */
    const lang = await ev(`
      var en={label:document.getElementById('mSupport').textContent.trim(),
        title:document.getElementById('sTitle').textContent.trim(),
        body:document.getElementById('sBody').textContent.trim(),
        note:document.getElementById('sNote').textContent.trim(),
        link:document.getElementById('sLink').textContent.trim()};
      window.__game.setLang('tr');
      var tr={label:document.getElementById('mSupport').textContent.trim(),
        title:document.getElementById('sTitle').textContent.trim(),
        body:document.getElementById('sBody').textContent.trim(),
        note:document.getElementById('sNote').textContent.trim(),
        link:document.getElementById('sLink').textContent.trim(),
        href:document.getElementById('sLink').getAttribute('href'),
        aria:document.getElementById('scr-support').getAttribute('aria-label')};
      var cr=document.querySelector('#scr-support .card').getBoundingClientRect();
      tr.ovfX=Math.max(0,document.documentElement.scrollWidth-window.innerWidth);
      tr.fits=cr.top>=-1&&cr.bottom<=window.innerHeight+1;
      tr.scrolls=document.getElementById('scr-support').scrollHeight>document.getElementById('scr-support').clientHeight+1;
      tr.mode=window.__game.mode();
      window.__game.setLang('en');
      var back={title:document.getElementById('sTitle').textContent.trim(),
        body:document.getElementById('sBody').textContent.trim()};
      return JSON.stringify({en:en,tr:tr,back:back});`);
    ok(lang && lang.tr && !lang.__err, name + ': dil değişimi okunamadı', lang);
    if (lang && lang.tr) {
      const same = ['label', 'title', 'body', 'note', 'link'].filter(k => lang.tr[k] === lang.en[k]);
      const empty = ['label', 'title', 'body', 'note', 'link'].filter(k => !lang.en[k] || !lang.tr[k]);
      ok(empty.length === 0, name + ': desteğin boş alanı', empty);
      ok(same.length === 0, name + ': çevirisi yapılmamış support alanı', same);
      ok(lang.tr.mode === 'support', name + ': dil değişimi ekranı kapattı', lang.tr.mode);
      ok(/destekle/i.test(lang.tr.label), name + ': TR buton etiketi yanlış', lang.tr.label);
      ok(/destekle/i.test(lang.tr.title), name + ': TR başlık yanlış', lang.tr.title);
      ok(/itch/i.test(lang.tr.link), name + ': TR bağlantı metninde itch yok', lang.tr.link);
      ok(lang.tr.href === URL, name + ': TR href değişti', lang.tr.href);
      ok(lang.tr.ovfX === 0, name + ': TR ekranında yatay taşma', lang.tr.ovfX);
      ok(lang.tr.fits, name + ': TR kartı ekrandan taşıyor');
      ok(!lang.tr.scrolls, name + ': TR ekranı kaydırmaya başladı');
      ok(lang.back.title === lang.en.title && lang.back.body === lang.en.body,
        name + ': EN’a dönüş support ekranını eski metnine boyamadı');
      if (name === 'phone-360') {
        await ev("window.__game.setLang('tr')");
        await wait(150);
        await shot('phone-360-support-tr');
        await ev("window.__game.setLang('en')");
      }
    }

    /* back navigation: the in-screen button, then Escape */
    const back = await ev(`
      document.getElementById('sBack').click();
      return JSON.stringify({mode:window.__game.mode(),
        menuVisible:!document.getElementById('scr-menu').hidden,
        supportHidden:document.getElementById('scr-support').hidden});`);
    ok(back && back.mode === 'menu' && back.menuVisible && back.supportHidden,
      name + ': Back menüye döndürmüyor', back);
    const esc = await ev(`
      document.getElementById('mSupport').click();
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
      return JSON.stringify({mode:window.__game.mode(),
        supportHidden:document.getElementById('scr-support').hidden});`);
    ok(esc && esc.mode === 'menu' && esc.supportHidden, name + ': Escape ekranı kapatmıyor', esc);

    /* a mouse pointer on the real coordinate, then a full play cycle, then the control again */
    const tapTo = async elId => {
      const bb = await ev(`var r=document.getElementById('${elId}').getBoundingClientRect();
        return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2});`);
      if (!bb || !bb.x) return 'no-rect';
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bb.x, y: bb.y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bb.x, y: bb.y, button: 'left', buttons: 1, clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bb.x, y: bb.y, button: 'left', buttons: 0, clickCount: 1 });
      await wait(150);
      return await ev('return window.__game.mode();');
    };
    const firstTap = await tapTo('mSupport');
    ok(firstTap === 'support', name + ': gerçek fare dokunuşu Support ekranını açmadı', firstTap);
    const backTap = await tapTo('sBack');
    ok(backTap === 'menu', name + ': gerçek fare dokunuşu Back ile menüye dönmedi', backTap);

    const cycle = await ev(`
      window.__game.newRun('SUPTST', true);
      var midPlay=window.__game.mode();
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
      var midPause=window.__game.mode();
      document.getElementById('pAbort').click();
      var midMenu=window.__game.mode();
      document.getElementById('mSupport').click();
      return JSON.stringify({midPlay:midPlay,midPause:midPause,midMenu:midMenu,after:window.__game.mode()});`);
    ok(cycle && cycle.midPlay === 'play' && cycle.midPause === 'pause' && cycle.midMenu === 'menu'
      && cycle.after === 'support', name + ': bir koşu döngüsünden sonra Support açılamadı', cycle);
    await ev("document.getElementById('sBack').click()");

    rows.push({ vp: name, en: open.label, tr: lang && lang.tr && lang.tr.label, minTap: open.minTap,
      linkH: open.linkH, ovfX: open.ovfX, fits: open.fits, cardScrolls: open.cardScrolls,
      href: open.href, realTap: firstTap });
  }

  // static-source guarantees, independent of any viewport
  const src = fs.readFileSync(FILE.replace('file://', ''), 'utf8');
  const inSrc = (src.match(/(?:^|[\s(])(?:src|srcset|poster|action|data)\s*=\s*["'][^"']*itch\.io/gim) || []);
  ok(inSrc.length === 0, 'bağış bağlantısı bir kaynak niteliğinde duruyor (ağ isteği açar)', inSrc.slice(0, 3));
  let at = 0, n = 0, allInHref = true;
  while ((at = src.indexOf(URL, at)) !== -1) { n++; if (!/href="$/.test(src.slice(Math.max(0, at - 8), at))) allInHref = false; at += URL.length; }
  ok(n > 0 && allInHref, 'itch.io URL’i yalnızca href içinde değil', { count: n });
  const ids = (src.match(/\bid="([A-Za-z0-9_-]+)"/g) || []).map(s => s.split('"')[1]);
  const dup = Array.from(new Set(ids.filter((v, i) => ids.indexOf(v) !== i)));
  ok(dup.length === 0, 'kaynakta tekrarlanan DOM id', dup);
  ok(!/Istanbul/i.test(src), 'kaynakta hâlâ İstanbul konumlandırması var');

  ok(external.length === 0, 'sayfa dışarı istek attı (zero-network iddiası kırıldı)', external.slice(0, 4));

  console.log(JSON.stringify(rows, null, 1));
  console.log('harici istek:', external.length ? external.slice(0, 5) : 'yok');
  const pngs = fs.readdirSync(OUT).filter(f => f.endsWith('.png')).map(f => path.join(OUT, f));
  console.log('ekran görüntüleri:\n' + pngs.join('\n'));
  console.log('\nHATALAR:', F.length ? F.join(' ;; ') : 'yok');
  ws.close(); chrome.kill();
  process.exit(F.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); chrome.kill(); process.exit(1); });
