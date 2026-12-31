#!/usr/bin/env node
// Dependency-free executable smoke for the real ontology page script and bundle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const bundle = fs.readFileSync(path.join(root, 'knowledge_ontology_data.js'), 'utf8');
const inlineScript = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)?.[1];
assert.ok(inlineScript, 'ontology page inline consumer script must exist');

class NodeStub {
  constructor(tag = '#fragment', text = '') {
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.listeners = new Map();
    this.hidden = false;
    this.open = false;
    this.value = 'all';
    this._text = text;
  }
  append(...items) { this.children.push(...items); }
  appendChild(item) { this.children.push(item); return item; }
  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) || [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }
  dispatchEvent(event) {
    event.target ||= this;
    for (const listener of this.listeners.get(event.type) || []) listener.call(this, event);
    return true;
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  querySelectorAll(selector) {
    const cls = selector.startsWith('.') ? selector.slice(1) : '';
    const found = [];
    const visit = node => {
      for (const child of node.children || []) {
        if (cls && String(child.className || '').split(/\s+/).includes(cls)) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }
  get textContent() { return this._text + this.children.map(child => child.textContent || '').join(''); }
  set textContent(value) { this._text = String(value); this.children = []; }
}

function runConsumer(data) {
  const nodes = [];
  const ids = new Map();
  const document = {
    createElement(tag) { const node = new NodeStub(tag); nodes.push(node); return node; },
    createTextNode(text) { return new NodeStub('#text', String(text)); },
    createDocumentFragment() { const node = new NodeStub(); nodes.push(node); return node; },
    getElementById(id) {
      if (!ids.has(id)) { const node = new NodeStub('div'); node.id = id; ids.set(id, node); nodes.push(node); }
      return ids.get(id);
    },
    querySelectorAll(selector) {
      const cls = selector.startsWith('.') ? selector.slice(1) : '';
      return nodes.filter(node => cls && String(node.className || '').split(/\s+/).includes(cls));
    },
  };
  const window = { KNOWLEDGE_ONTOLOGY_DATA: data };
  document.getElementById('ontology-data-status').hidden = true;
  const context = vm.createContext({ window, document, console });
  vm.runInContext(inlineScript, context, { filename: 'ontology/index.html inline consumer' });
  return { document, window };
}

const bundleContext = vm.createContext({ window: {}, console });
vm.runInContext(bundle, bundleContext, { filename: 'knowledge_ontology_data.js' });
const { document, window } = runConsumer(bundleContext.window.KNOWLEDGE_ONTOLOGY_DATA);

const versionMessage = document.getElementById('ontology-data-status');
assert.equal(versionMessage.hidden, true, 'schema 3.0 must render without a failure message');

const epistemic = document.getElementById('epistemic-list').children;
const byAssertionId = new Map(epistemic.map(card => [card.dataset.assertionId, card]));
for (const [id, status] of [
  ['assert-relation-001', 'косвенное свидетельство'],
]) {
  const card = byAssertionId.get(id);
  assert.ok(card, `${id} must be rendered in the epistemic section`);
  assert.match(card.textContent, new RegExp(status));
  const assertion = window.KNOWLEDGE_ONTOLOGY_DATA.sourceAssertions.find(row => row.id === id);
  assert.ok(card.textContent.includes(assertion.sourceBasis.locator), `${id} must retain rendered provenance locator`);
}
assert.equal(byAssertionId.has('assert-relation-007'), false,
  'non-publishable hypothesis must not be presented in the consumer epistemic section');
assert.equal(window.KNOWLEDGE_ONTOLOGY_DATA.sourceAssertions.find(row => row.id === 'assert-relation-007').publishable, false,
  'the hidden hypothesis must remain retained in the source assertion data');

// Control: the ordinary relation list still renders published relation status,
// evidence labels, and its own provenance independently of epistemic cards.
const relationText = document.getElementById('relation-list').textContent;
assert.match(relationText, /Статус:/);
assert.match(relationText, /Свидетельство:/);
assert.match(relationText, /Место:/);
assert.match(relationText, /принято условно/);
assert.match(relationText, /Условный редакционный вывод · косвенная связь · не установленный факт/);
assert.match(relationText, /Достаточность: не оценивалось/);

for (const data of [
  { meta: {}, terms: [], clusters: [] },
  { meta: { schemaVersion: '2.0' }, terms: [], clusters: [] },
]) {
  const rejected = runConsumer(data).document.getElementById('ontology-data-status');
  assert.equal(rejected.hidden, false, 'missing or unsupported schema must show a visible failure message');
  assert.match(rejected.textContent, /Данные онтологии не отображены/);
  assert.match(rejected.textContent, /schemaVersion "3\.0"/);
  assert.equal(rejected.textContent.includes('отсутствует'), !data.meta.schemaVersion,
    'message must distinguish missing schemaVersion from an unsupported version');
  assert.equal(rejected.querySelectorAll('.term-card').length, 0, 'unsupported data must not render ontology content');
}

// Exercise the real search control listener and verify both rendered cards and
// its visible result count against the bundle's matching term records.
const query = 'закупке';
const search = document.getElementById('term-search');
search.value = query;
assert.ok(search.listeners.get('input')?.length, 'term-search must register an input listener');
search.dispatchEvent({ type: 'input' });
const matchingTermIds = new Set(window.KNOWLEDGE_ONTOLOGY_DATA.terms.filter(term => {
  const defs = term.definitions || [];
  const searchable = [term.label, term.kind, term.entityLevel,
    ...defs.flatMap(def => [def.text, def.context, def.sourceLabel])]
    .join(' ').toLocaleLowerCase('ru');
  return searchable.includes(query);
}).map(term => term.id));
const termCards = document.querySelectorAll('.term-card');
const visibleTermIds = new Set(termCards.filter(card => !card.hidden).map(card => card.dataset.term));
assert.ok(matchingTermIds.size > 0 && matchingTermIds.size < window.KNOWLEDGE_ONTOLOGY_DATA.terms.length,
  'search query must select a non-empty subset of terms');
assert.deepEqual([...visibleTermIds].sort(), [...matchingTermIds].sort());
assert.equal(document.getElementById('term-count').textContent, `Найдено понятий: ${matchingTermIds.size}`);
console.log('Ontology consumer smoke passed: schema fail-closed behavior, conditional relation qualification, epistemic rendering, and term-search filtering.');
