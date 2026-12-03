import assert from 'node:assert/strict';
import fs from 'node:fs';
import routes from '../config/legacy-routes.json' with {type:'json'};
for(const p of routes)assert.ok(fs.existsSync('dist/'+p+'index.html'),'Missing historical URL: '+p);
const files=fs.readdirSync('dist',{recursive:true});
assert.ok(!files.some(f=>/__editorial_private__|__editorial_portrait__|ginka-player|reader-rendering-test-fixture|\.xp3$/i.test(f)));
for(const file of files.filter(f=>f.endsWith('.html')))assert.doesNotMatch(fs.readFileSync('dist/'+file,'utf8'),/__editorial_private__|__editorial_portrait__|ginka-xp3-assets|data-vn-room/);
console.log('Verified '+routes.length+' legacy paths and private asset separation');
