/* <doc-slot> — PDF viewer with page-turn controls. Renders pages to canvas with pdf.js.
   Attributes: src (PDF url), id (persistence key for dropped files, IndexedDB), label,
   placeholder, height, no-mode. If rendering fails, shows a titled card linking to the PDF. */
(() => {
  const EDIT = (() => {
    try { if (/[?&](edit|editor)=1/.test(location.search)) return true; } catch (e) {}
    try { if (localStorage.getItem('om-edit') === '1') return true; } catch (e) {}
    return false;
  })();
  const V = '4.6.82';
  let libP = null;
  const lib = () => libP || (libP = import(`https://cdn.jsdelivr.net/npm/pdfjs-dist@${V}/build/pdf.min.mjs`).then(m => {
    m.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${V}/build/pdf.worker.min.mjs`;
    return m;
  }));

  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('doc-slot', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const put = async (k, v) => { const db = await idb(); return new Promise(r => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(v, k); t.oncomplete = r; }); };
  const get = async k => { const db = await idb(); return new Promise(r => { const q = db.transaction('files', 'readonly').objectStore('files').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); };

  class DocSlot extends HTMLElement {
    connectedCallback() {
      if (this._built) return;
      this._built = true;
      this.style.display = 'block';
      this.attachShadow({ mode: 'open' });
      const h = this.getAttribute('height') || 'min(620px, 62vh)';
      this._h = h;
      this.shadowRoot.innerHTML = `
        <style>
          :host { display:block; }
          .box { position:relative; border:1px solid var(--color-neutral-800,#2c2f42); border-radius:8px; overflow:hidden;
            background:color-mix(in srgb, var(--color-text,#eee) 4%, transparent); }
          [hidden] { display:none !important; }
          .bar { display:flex; align-items:center; gap:10px; padding:8px 10px; border-bottom:1px solid var(--color-divider,#282b3c);
            font:400 12px/18px var(--font-body, system-ui); color:var(--color-neutral-400,#8e92a6); }
          .bar .lbl { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; }
          .bar a { margin-left:auto; color:var(--color-accent-300,#9ea2fa); text-decoration:none; white-space:nowrap; }
          .bar a:hover { text-decoration:underline; }
          .stage { position:relative; height:${h}; display:flex; align-items:center; justify-content:center; overflow:hidden; }
          .stage canvas, .stage img { display:block; max-width:100%; max-height:100%; width:auto; height:auto; box-shadow:0 1px 3px rgba(0,0,0,.12); background:#fff; }
          .stage.tall { height:auto; max-height:min(88vh, 1100px); display:block; overflow-y:auto; overscroll-behavior:contain; padding:0; }
          .stage.tall canvas, .stage.tall img { width:min(100%, 760px); max-width:none; max-height:none; margin:0 auto; }
          .msg { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; padding:24px; text-align:center;
            font:400 13px/20px var(--font-body, system-ui); color:var(--color-neutral-400,#8e92a6); }
          .msg a { color:var(--color-accent-300,#9ea2fa); font-size:14px; }
          .nav { display:flex; align-items:center; justify-content:center; gap:14px; padding:8px 10px; border-top:1px solid var(--color-divider,#282b3c);
            font:400 12px/18px var(--font-body, system-ui); color:var(--color-neutral-400,#8e92a6); }
          .nav button { width:34px; height:34px; border-radius:100px; border:1px solid var(--color-accent-300,#9ea2fa); background:transparent;
            color:var(--color-accent-300,#9ea2fa); font-size:16px; line-height:1; cursor:pointer; display:flex; align-items:center; justify-content:center; }
          .nav button:hover { background:color-mix(in srgb, var(--color-accent-300,#9ea2fa) 12%, transparent); }
          .nav button:disabled { opacity:.35; cursor:default; background:transparent; }
          .nav button:focus-visible { outline:2px solid var(--color-accent,#9184d9); outline-offset:2px; }
          .empty { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; min-height:220px; padding:28px; text-align:center;
            border:1px dashed var(--color-neutral-700,#3a3e54); border-radius:8px; color:var(--color-neutral-400,#8e92a6);
            font:400 14px/22px var(--font-body, system-ui); cursor:pointer; }
          .empty.over { border-color:var(--color-accent-300,#9ea2fa); }
        </style>
        <div class="box" hidden>
          <div class="bar"><span class="lbl"></span><a class="dl" target="_blank" rel="noopener">Open full PDF</a></div>
          <div class="stage"><div class="msg">Loading document…</div></div>
          <div class="nav" hidden>
            <button class="prev" type="button" aria-label="Previous page">&#8249;</button>
            <span class="count">1 / 1</span>
            <button class="next" type="button" aria-label="Next page">&#8250;</button>
          </div>
        </div>
        <div class="empty" hidden><strong style="font-weight:500">${this.getAttribute('placeholder') || 'Drop a PDF'}</strong><span>drag a file here, or click to browse</span></div>`;
      const r = this.shadowRoot;
      this.$ = { box: r.querySelector('.box'), stage: r.querySelector('.stage'), msg: r.querySelector('.msg'), nav: r.querySelector('.nav'),
        prev: r.querySelector('.prev'), next: r.querySelector('.next'), count: r.querySelector('.count'), lbl: r.querySelector('.lbl'),
        dl: r.querySelector('.dl'), empty: r.querySelector('.empty') };
      this.$.lbl.textContent = this.getAttribute('label') || '';
      this.$.prev.onclick = () => this.go(-1);
      this.$.next.onclick = () => this.go(1);
      this.$.empty.onclick = () => this.browse();
      ['dragenter', 'dragover'].forEach(e => this.$.empty.addEventListener(e, ev => { ev.preventDefault(); this.$.empty.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(e => this.$.empty.addEventListener(e, () => this.$.empty.classList.remove('over')));
      this.$.empty.addEventListener('drop', ev => { ev.preventDefault(); const f = ev.dataTransfer.files[0]; if (f) this.load(f); });
      let sx = null;
      this.$.stage.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
      this.$.stage.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) this.go(dx < 0 ? 1 : -1); sx = null; });
      this.restore();
    }
    browse() {
      const i = document.createElement('input');
      i.type = 'file'; i.accept = 'application/pdf';
      i.onchange = () => i.files[0] && this.load(i.files[0]);
      i.click();
    }
    markEmpty() {
      if (EDIT) { this.$.empty.hidden = false; return; }
      this.setAttribute('data-om-empty', '');
      this.style.display = 'none';
    }
    pageImgs() {
      const all = [...this.querySelectorAll(':scope > img')];
      const es = document.documentElement.getAttribute('data-lang') === 'es';
      const esImgs = all.filter(i => i.dataset.lang === 'es');
      return (es && esImgs.length ? esImgs : all.filter(i => i.dataset.lang !== 'es')).map(i => i.getAttribute('src'));
    }
    langSrc() {
      const es = document.documentElement.getAttribute('data-lang') === 'es';
      return (es && this.getAttribute('src-es')) || this.getAttribute('src');
    }
    watchLang() {
      if (this._langObs || !(this.hasAttribute('src-es') || this.querySelector(':scope > img[data-lang="es"]'))) return;
      this._langObs = new MutationObserver(() => {
        const s = this.langSrc();
        if (s && s !== this._src) {
          this._started = false; this._shown = false; this.doc = null; this.pages = null;
          this.$.nav.hidden = true;
          this.$.stage.classList.remove('tall');
          this.$.stage.innerHTML = '<div class="msg">Loading document…</div>';
          this.open(s, s.split('/').pop());
          this._started = true;
          this.render(s);
        }
      });
      this._langObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
    }
    async restore() {
      this.watchLang();
      new MutationObserver(() => {
        if (this.doc && this.doc.imgs) return;
        if (!this.pageImgs().length || !this._url) return;
        this._shown = false; this.doc = null; this.pages = null;
        this.render(this._url);
      }).observe(this, { childList: true });
      const src = this.langSrc();
      if (src) return this.open(src, src.split('/').pop());
      if (this.id) {
        let blob = null;
        try { blob = await get(this.id); } catch (e) {}
        if (blob) return this.open(URL.createObjectURL(blob), blob.name || '');
      }
      this.markEmpty();
    }
    async load(file) {
      if (this.id) { try { await put(this.id, file); } catch (e) {} }
      this.open(URL.createObjectURL(file), file.name || '');
    }
    open(url, name) {
      this.removeAttribute('data-om-empty');
      this.style.display = 'block';
      this.$.empty.hidden = true;
      this.$.box.hidden = false;
      this.$.dl.href = url;
      if (name) this.$.dl.setAttribute('download', name);
      this._url = url; this._name = name; this._src = url;
      const start = () => { if (!this._started && this._src === url) { this._started = true; this.render(url); } };
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '1200px' });
        io.observe(this);
      }
      setTimeout(start, 2500);
    }
    async render(url) {
      const failTimer = setTimeout(() => { if (!this._shown) this.fail(); }, 20000);
      try {
        let imgs = this.pageImgs();
        // page images arrive as light-DOM children, possibly just after the element connects
        for (let k = 0; !imgs.length && k < 10; k++) { await new Promise(r => setTimeout(r, 100)); imgs = this.pageImgs(); }
        if (imgs.length) {
          this.doc = { numPages: imgs.length, imgs };
        } else {
          const m = await lib();
          this.doc = await m.getDocument({ url, isEvalSupported: false }).promise;
        }
        this.pages = new Array(this.doc.numPages);
        this.page = 1;
        await this.show(1);
        this._shown = true;
        clearTimeout(failTimer);
        if (this.doc.numPages > 1) this.$.nav.hidden = false;
        this.paintNav();
      } catch (e) {
        clearTimeout(failTimer);
        // page images: retry a few times before giving up (slow network, tab in background)
        if (this.doc && this.doc.imgs && (this._retries = (this._retries || 0) + 1) <= 5) {
          this.pages = null; this.doc = null;
          return setTimeout(() => this.render(url), 1200);
        }
        this.fail();
      }
    }
    async draw(p) {
      if (this.pages[p - 1]) return this.pages[p - 1];
      if (this.doc.imgs) {
        const im = new Image();
        im.alt = (this.getAttribute('label') || 'Document') + ', page ' + p;
        im.decoding = 'async';
        im.src = this.doc.imgs[p - 1];
        await new Promise((res, rej) => { if (im.complete && im.naturalWidth) return res(); im.onload = res; im.onerror = rej; });
        this.pages[p - 1] = im;
        return im;
      }
      const pg = await this.doc.getPage(p);
      const vp0 = pg.getViewport({ scale: 1 });
      const w = Math.min(760, Math.max(480, this.clientWidth || 720));
      const scale = (w * Math.min(2, window.devicePixelRatio || 1)) / vp0.width;
      const vp = pg.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      this.pages[p - 1] = c;
      return c;
    }
    async show(p) {
      const doc = this.doc;
      const c = await this.draw(p);
      if (p !== this.page || doc !== this.doc) return;
      const st = this.$.stage;
      // portrait pages: fit to width and scroll vertically instead of shrinking to the frame height
      const boxRatio = (st.clientHeight || 1) / (st.clientWidth || 1);
      const pageRatio = (c.naturalHeight || c.height) / (c.naturalWidth || c.width);
      st.classList.toggle('tall', pageRatio > Math.max(1, boxRatio) * 1.02);
      st.innerHTML = '';
      st.appendChild(c);
      st.scrollTop = 0;
      if (p < this.doc.numPages) this.draw(p + 1).catch(() => {});
    }
    go(d) {
      if (!this.doc) return;
      const n = Math.min(this.doc.numPages, Math.max(1, this.page + d));
      if (n === this.page) return;
      this.page = n;
      this.paintNav();
      this.show(n).catch(() => {});
    }
    paintNav() {
      if (!this.doc) return;
      this.$.count.textContent = this.page + ' / ' + this.doc.numPages;
      this.$.prev.disabled = this.page <= 1;
      this.$.next.disabled = this.page >= this.doc.numPages;
    }
    fail() {
      if (this._shown) return;
      this.$.nav.hidden = true;
      const es = document.documentElement.getAttribute('data-lang') === 'es';
      this.$.stage.innerHTML = '<div class="msg"><strong style="font-weight:500;color:var(--color-text,#222)">' +
        (this.getAttribute('label') || 'Document') + '</strong><a href="' + this._url + '" target="_blank" rel="noopener"' +
        (this._name ? ' download="' + this._name + '"' : '') + '>' + (es ? 'Abrir el PDF' : 'Open the PDF') + ' &rarr;</a></div>';
    }
  }
  if (!customElements.get('doc-slot')) customElements.define('doc-slot', DocSlot);
})();
