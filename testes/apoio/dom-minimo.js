// DOM mínimo para rodar as telas de site/js/tela no Node, sem biblioteca.
// Suporta o que as telas usam: el(), append/replaceChildren/remove, atributos, value/checked/hidden,
// eventos (addEventListener + `dispatch`), seletores simples (tag, #id, .classe, [atributo], [atributo="v"], com descendente por espaço)
// e a ordem do documento (compareDocumentPosition). `focus` e `scrollIntoView` guardam as chamadas em `focos` e `rolagens`.
const casa = (no, s) => {
  const m = s.match(/^([\w-]*)((?:[#.][\w-]+|\[[\w-]+(?:="[^"]*")?\])*)$/);
  if (!m || no.tagName.startsWith('#')) return false;
  if (m[1] && no.tagName !== m[1].toUpperCase()) return false;
  return [...m[2].matchAll(/#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, id, cl, at, v]) =>
    id ? no.id === id : cl ? no.classes.includes(cl) : no.hasAttribute(at) && (v === undefined || no.attrs[at] === v));
};

const ancestrais = (n) => { const l = []; for (let a = n.parent; a; a = a.parent) l.push(a); return l; };

class No {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.attrs = {}; this.children = []; this.parent = null;
    this.ouvintes = {}; this._text = ''; this.focos = []; this.rolagens = [];
  }
  addEventListener(n, f) { (this.ouvintes[n] ??= []).push(f); }
  dispatch(n, evento = {}) { for (const f of this.ouvintes[n] ?? []) f({ key: '', preventDefault() {}, ...evento }); }
  setAttribute(n, v) { this.attrs[n] = String(v); if (n === 'value') this._value = String(v); if (n === 'checked') this._checked = true; }
  getAttribute(n) { return this.attrs[n] ?? null; }
  removeAttribute(n) { delete this.attrs[n]; }
  hasAttribute(n) { return n in this.attrs; }
  get id() { return this.attrs.id ?? ''; } set id(v) { this.attrs.id = String(v); }
  get classes() { return (this.attrs.class ?? '').split(/\s+/); }
  get value() { return this._value ?? ''; } set value(v) { this._value = String(v); }
  get checked() { return this._checked ?? false; } set checked(v) { this._checked = Boolean(v); }
  get hidden() { return 'hidden' in this.attrs; } set hidden(v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; }
  append(...fs) {
    for (const f of fs) { const c = typeof f === 'string' ? Object.assign(new No('#text', this.ownerDocument), { _text: f }) : f; c.parent = this; this.children.push(c); }
  }
  replaceChildren(...fs) { this.children = []; this.append(...fs); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  get textContent() { return this.tagName === '#TEXT' ? this._text : this.children.map((c) => c.textContent).join(''); }
  set textContent(t) { this.children = []; if (t) this.append(String(t)); }
  *todos() { for (const c of this.children) { yield c; yield* c.todos(); } }
  querySelectorAll(sel) {
    const partes = sel.trim().split(/\s+/);
    const cadeia = (n, i) => casa(n, partes[i]) && (i === 0 || ancestrais(n).some((a) => cadeia(a, i - 1)));
    return [...this.todos()].filter((n) => cadeia(n, partes.length - 1));
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  closest(sel) { for (let n = this; n; n = n.parent) if (casa(n, sel)) return n; return null; }
  contains(no) { for (let n = no; n; n = n.parent) if (n === this) return true; return false; }
  // 4 se `outro` vem depois deste no documento (FOLLOWING), 2 se antes (PRECEDING)
  compareDocumentPosition(outro) {
    const ordem = [...this.ownerDocument.body.todos()];
    return ordem.indexOf(outro) > ordem.indexOf(this) ? 4 : 2;
  }
  focus(opcoes) { this.focos.push(opcoes ?? null); this.ownerDocument.activeElement = this; }
  scrollIntoView(opcoes) { this.rolagens.push(opcoes ?? null); }
  getClientRects() { return []; }
  showModal() { this.open = true; } close() { this.open = false; this.dispatch('close'); }
}

/** Instala `document` e `window` globais; devolve a função que os tira. */
export function instalarDom() {
  const antes = { document: globalThis.document, window: globalThis.window };
  const doc = { activeElement: null };
  doc.body = new No('body', doc);
  Object.assign(doc, {
    createElement: (t) => new No(t, doc), createElementNS: (_, t) => new No(t, doc),
    getElementById: (id) => { for (const n of doc.body.todos()) if (n.id === id) return n; return null; },
  });
  globalThis.document = doc;
  globalThis.window = { scrollTo() {} };
  return () => {
    for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  };
}
