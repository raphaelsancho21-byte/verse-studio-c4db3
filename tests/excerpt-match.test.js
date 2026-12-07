import test from 'node:test';
import assert from 'node:assert/strict';
import {findExcerpt} from '../excerpt-match.js';
const words=s=>s.split(' ').map((text,i)=>({text,start:i*.5,end:i*.5+.4}));
test('finds middle excerpt without original timestamps',()=>{const r=findExcerpt(words('we can walk home tonight'),'before dawn we can walk home tonight after sunrise');assert.equal(r.text,'we can walk home tonight');assert.deepEqual(r.anchors[0],[0,2]);});
test('preserves repetitions',()=>assert.equal(findExcerpt(words('go go go home now'),'start go go go home now end').text,'go go go home now'));
test('rejects unrelated lyrics',()=>assert.throws(()=>findExcerpt(words('the moon is bright'),'another completely different song')));
