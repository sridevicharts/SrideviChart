import fs from 'node:fs';
const css = await (await fetch('https://fonts.googleapis.com/css2?family=Archivo:wght@400;600&family=Archivo+Black&display=swap',{headers:{'User-Agent':'Mozilla/5.0'}})).text();
const rules=[...css.matchAll(/font-family: '([^']+)';[\s\S]*?src: url\(([^)]+)\)/g)];
for(const family of ['Archivo','Archivo Black']){const rule=rules.filter(r=>r[1]===family).at(-1);if(!rule)throw new Error(css);const response=await fetch(rule[2]);fs.writeFileSync('public/'+(family==='Archivo'?'archivo.woff2':'archivo-black.woff2'),Buffer.from(await response.arrayBuffer()));}
console.log('Self-hosted design fonts downloaded.');
