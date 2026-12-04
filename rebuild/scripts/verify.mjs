import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import legacy from '../data/legacy.json' with {type:'json'};
import artwork from '../data/artwork.json' with {type:'json'};
import media from '../data/media.json' with {type:'json'};
const read=path=>fs.readFile('dist/'+path);
for(const route of [...legacy.routes,'','about/','links/']){
 const page=await read(route+'index.html');
 assert.ok(page.includes('<main'),route);
}
for(const [file,sha] of Object.entries(media)){
 const slash=file.indexOf('/'), route=legacy.posts[file.slice(0,slash)].route;
 const output=await read(route+file.slice(slash+1));
 assert.equal(createHash('sha256').update(output).digest('hex'),sha,file);
}
assert.deepEqual((await fs.readdir('dist/art')).sort(),artwork.map(a=>a.name).sort());
for(const asset of artwork){const bytes=await read('art/'+asset.name);assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);}
await read('404.html');
for (const denied of ['site-source','source','live2d','voice-config.json'])await assert.rejects(fs.stat('dist/'+denied));
console.log('Verified '+legacy.routes.length+' old URL files, '+Object.keys(media).length+' unchanged attachments, and no legacy runtime');
