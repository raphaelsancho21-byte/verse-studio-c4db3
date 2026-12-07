import test from 'node:test';import assert from 'node:assert/strict';import {alignReference} from '../reference-align.js';
const timed=s=>s.split(' ').map((text,i)=>({text,start:i,end:i+.8}));
test('substitui erro e conserva âncoras',()=>{const r=alignReference(timed('I dance you'),'I miss you');assert.equal(r.words.map(w=>w.text).join(' '),'I miss you');assert.equal(r.words[1].start,1);assert.equal(r.words[2].start,2);assert.equal(r.estimated,1)});
test('recupera palavra ausente em intervalo',()=>{const r=alignReference([{text:'I',start:0,end:.2},{text:'you',start:1,end:1.5}],'I love you');assert.equal(r.words[1].start,.2);assert.equal(r.words[1].end,1)});
test('preserva todas as repetições e seus tempos',()=>{const old=timed('I love you I love you');const r=alignReference(old,'I love you I love you');assert.deepEqual(r.words,old);assert.equal(r.estimated,0)});
test('remove alucinação sem deslocar âncoras',()=>{const r=alignReference(timed('I thank you for watching love you'),'I love you');assert.equal(r.words.length,3);assert.equal(r.words[1].start,5);assert.equal(r.words[2].start,6)});
test('rejeita referência incompatível',()=>assert.throws(()=>alignReference(timed('I love you'),'outra letra completamente diferente')));
