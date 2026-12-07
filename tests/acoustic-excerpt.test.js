import test from 'node:test';
import assert from 'node:assert/strict';
import {locateAcousticExcerpt} from '../acoustic-excerpt.js';
import {validatedWords,makeTimedGroups} from '../sync-validation.js';

const labels=['-',..."abcdefghijklmnopqrstuvwxyz'"];
function fixture(text,{prefix=18,suffix=12,stretch=1,noisy=false}={}){
 const seq=Array(prefix).fill('-');
 for(const ch of text){if(ch===' '){seq.push(...Array(4*stretch).fill('-'));continue;}seq.push(...Array(stretch).fill(ch),'-');}
 seq.push(...Array(suffix).fill('-'));
 return {labels,frames:seq.map((ch,i)=>labels.map((l,j)=>Math.log(l===ch?(noisy?.55:.95):(noisy&&j===(i*7+3)%labels.length?.18:(noisy?.27:.05)/(labels.length-1))))),duration:seq.length*.02};
}
test('identifies middle excerpt rather than the whole reference',()=>{const r=locateAcousticExcerpt('before sunrise we can walk home tonight after dawn',fixture('we can walk home tonight'));assert.equal(r.text,'we can walk home tonight');assert.ok(r.words[0].start>=.34);assert.ok(r.words.at(-1).end<1.6);});
test('preserves repeated words',()=>assert.equal(locateAcousticExcerpt('start go go go home now finish',fixture('go go go home now')).text,'go go go home now'));
test('recognizes noisy CTC probabilities',()=>assert.equal(locateAcousticExcerpt('we saw the sun rise above the hills',fixture('sun rise above the hills',{noisy:true})).text,'sun rise above the hills'));
test('does not use original lyric timing when audio stretches',()=>{const r=locateAcousticExcerpt('before we can walk home tonight after',fixture('we can walk home tonight',{stretch:4}));assert.equal(r.text,'we can walk home tonight');assert.ok(r.words.at(-1).end>3);});
test('rejects silence',()=>assert.throws(()=>locateAcousticExcerpt('we can walk home tonight',fixture(''))));
test('rejects unrelated vocal evidence',()=>assert.throws(()=>locateAcousticExcerpt('we can walk home tonight',fixture('zzzzz xxxxx qqqqq'))));
test('rejects a reference covering only a fraction of vocal evidence',()=>assert.throws(()=>locateAcousticExcerpt('we can walk home tonight',fixture('we can walk home tonight zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'))));
const words=[{text:'we',start:.2,end:.4},{text:'go',start:.5,end:.8},{text:'go',start:2.1,end:2.3},{text:'home',start:2.4,end:2.8}];
test('preserves pauses and original timestamps',()=>{const groups=makeTimedGroups(validatedWords(words,3),[{words}]);assert.equal(groups.length,2);assert.equal(groups[0].end,.8);assert.equal(groups[1].start,2.1);assert.deepEqual(groups.flatMap(g=>g.words),words);});
test('rejects overlapping and out-of-bounds timestamps',()=>{assert.throws(()=>validatedWords([{text:'late',start:2,end:4}],3));assert.throws(()=>validatedWords([{text:'a',start:0,end:1},{text:'b',start:.5,end:2}],3));});
test('rejects semantic regrouping which changes times',()=>{const groups=makeTimedGroups(words,[{words:words.map(w=>({...w,start:w.start+.1}))}]);assert.deepEqual(groups.flatMap(g=>g.words),words);});
