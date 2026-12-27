// node build.mjs  -> dist/DLA-Plan.html (một file, chạy offline) và dist/web/ (6 file, để đăng artifact)
import fs from 'fs';
const R = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const inline = t => '<script>' + t.split('//# sourceMappingURL')[0].replaceAll('</script', '<\\/script') + '</script>';
const html = R('src/index.html'), cad = R('src/cad.js'), pc = R('vendor/polygon-clipping.js'), acad = R('vendor/acad-ts.js'), pdf = R('src/pdf.js'), fonts = R('vendor/fonts.js');
const put = (s, a, b) => { if (s.split(a).length !== 2) throw Error('Không thấy đúng một chỗ: ' + a); return s.split(a).join(b); };
let one = put(html, '<script src="polygon-clipping.js"></script>', inline('/* polygon-clipping 0.15.7, MIT */' + pc));
one = put(one, '<script src="cad.js"></script>', inline(cad));
one = put(one, '<script src="pdf.js"></script>', inline(pdf));
one = put(one, '</body>', inline(acad) + inline(fonts) + '</body>');
fs.mkdirSync(new URL('dist/web/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('dist/DLA-Plan.html', import.meta.url), one);
for (const [n, t] of [['index.html', html], ['cad.js', cad], ['polygon-clipping.js', pc], ['acad-ts.js', acad], ['pdf.js', pdf], ['fonts.js', fonts]]) fs.writeFileSync(new URL('dist/web/' + n, import.meta.url), t);
console.log('OK dist/DLA-Plan.html', (one.length / 1e6).toFixed(2) + ' MB');
