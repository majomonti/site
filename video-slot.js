/* <video-slot> — native video drop target. Attributes: src (initial video url),
   id (persistence key for dropped files, IndexedDB), placeholder, poster, height. */
(() => {
  const EDIT = (() => {
    try { if (/[?&](edit|editor)=1/.test(location.search)) return true; } catch (e) {}
    try { if (localStorage.getItem('om-edit') === '1') return true; } catch (e) {}
    return false;
  })();
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('video-slot', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const put = async (k, v) => { const db = await idb(); return new Promise(r => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(v, k); t.oncomplete = r; }); };
  const get = async k => { const db = await idb(); return new Promise(r => { const q = db.transaction('files', 'readonly').objectStore('files').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); };

  class VideoSlot extends HTMLElement {
    connectedCallback() {
      if (this._built) return;
      this._built = true;
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = `
        <style>
          :host { display:block; }
          video { display:block; width:100%; border-radius:8px; background:#000; }
          .empty { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; min-height:220px; padding:28px; text-align:center;
            border:1px dashed var(--color-neutral-700,#3a3e54); border-radius:8px; color:var(--color-neutral-400,#8e92a6);
            font:400 14px/22px var(--font-body, system-ui); cursor:pointer; }
          .empty.over { border-color:var(--color-accent-300,#9ea2fa); color:var(--color-accent-200,#bfc2ff); }
        </style>
        <video controls playsinline hidden></video>
        <div class="empty"><strong style="font-weight:500">${this.getAttribute('placeholder') || 'Drop a video'}</strong><span>drag an MP4 here, or click to browse</span></div>`;
      this.v = this.shadowRoot.querySelector('video');
      this.e = this.shadowRoot.querySelector('.empty');
      const h = this.getAttribute('height'); if (h) this.v.style.maxHeight = h;
      const poster = this.getAttribute('poster'); if (poster) this.v.poster = poster;
      this.e.onclick = () => {
        const i = document.createElement('input');
        i.type = 'file'; i.accept = 'video/*';
        i.onchange = () => i.files[0] && this.load(i.files[0]);
        i.click();
      };
      ['dragenter', 'dragover'].forEach(t => this.e.addEventListener(t, ev => { ev.preventDefault(); this.e.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(t => this.e.addEventListener(t, () => this.e.classList.remove('over')));
      this.e.addEventListener('drop', ev => { ev.preventDefault(); const f = ev.dataTransfer.files[0]; if (f) this.load(f); });
      if (!EDIT) { this.e.hidden = true; this.e.style.display = 'none'; this.probeEmpty(); }
      this.restore();
    }
    async probeEmpty() {
      if (this.getAttribute('src')) return;
      let blob = null;
      try { if (this.id) blob = await get(this.id); } catch (e) {}
      if (blob) return;
      this.markEmpty();
    }
    markEmpty() {
      if (EDIT || this._markedEmpty) return;
      this._markedEmpty = true;
      const st = document.createElement('style');
      st.textContent = ':host{display:none !important}';
      this.shadowRoot.appendChild(st);
      this._emptyStyle = st;
      const assert = () => { if (this._markedEmpty && !this.hasAttribute('data-om-empty')) this.setAttribute('data-om-empty', ''); };
      assert();
      new MutationObserver(assert).observe(this, { attributes: true, attributeFilter: ['data-om-empty'] });
    }
    unmarkEmpty() {
      this._markedEmpty = false;
      if (this._emptyStyle) { this._emptyStyle.remove(); this._emptyStyle = null; }
      this.removeAttribute('data-om-empty');
    }
    async restore() {
      if (this.id) { const b = await get(this.id); if (b) return this.show(URL.createObjectURL(b)); }
      const src = this.getAttribute('src'); if (src) return this.show(src);
    }
    async load(file) {
      if (this.id) { try { await put(this.id, file); } catch (e) {} }
      this.show(URL.createObjectURL(file));
    }
    show(url) { this.v.src = url; this.v.hidden = false; this.e.hidden = true; }
  }
  if (!customElements.get('video-slot')) customElements.define('video-slot', VideoSlot);
})();
