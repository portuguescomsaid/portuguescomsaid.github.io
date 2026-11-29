// يبني dist/: ملف index.html واحد (CSS وJS مضمّنان) + عامل الخدمة + الأيقونات
import fs from 'node:fs'; import path from 'node:path';
const src = 'src', out = 'dist';
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(src, 'css/style.css'), 'utf8');
html = html.replace(/<!--CSS-->[\s\S]*<!--\/CSS-->/, () => '<style>\n' + css + '\n</style>');
const js = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => '/* ' + m[1] + ' */\n' + fs.readFileSync(path.join(src, m[1]), 'utf8')).join('\n');
html = html.replace(/<!--JS-->[\s\S]*<!--\/JS-->/, () => '<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>');
fs.writeFileSync(path.join(out, 'index.html'), html);
for (const f of ['sw.js', 'manifest.webmanifest', 'admin.html']) fs.copyFileSync(path.join(src, f), path.join(out, f));
for (const f of fs.readdirSync(path.join(src, 'icons'))) fs.copyFileSync(path.join(src, 'icons', f), path.join(out, 'icons', f));
fs.cpSync(path.join(src, 'audio'), path.join(out, 'audio'), { recursive: true });
console.log('built', (fs.statSync(path.join(out, 'index.html')).size / 1024).toFixed(1) + ' KB');
