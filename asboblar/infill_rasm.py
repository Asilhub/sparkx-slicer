#!/usr/bin/env python3
"""Har bir infill turi uchun haqiqiy kesilgan qatlamdan kichik SVG rasm yasaydi: Resources/web/infill/<tur>.svg"""
import json, os, re, struct, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P, OUT = ROOT + '/Resources/profil/', ROOT + '/Resources/web/infill/'
ORCA = '/Applications/OrcaSlicer.app/Contents/MacOS/OrcaSlicer'
os.makedirs(OUT, exist_ok=True)
TURLAR = re.findall(r"'?([\w-]+)'?: '", re.search(r'INFILL = \{(.*?)\};', open(ROOT + '/Resources/web/sozlama.js').read(), re.S).group(1))
v = [(x, y, z) for x in (100, 160) for y in (100, 160) for z in (0, 12)]
f = [(0,1,3),(0,3,2),(4,6,7),(4,7,5),(0,4,5),(0,5,1),(2,3,7),(2,7,6),(0,2,6),(0,6,4),(1,5,7),(1,7,3)]
STL = b'\0' * 80 + struct.pack('<I', 12) + b''.join(struct.pack('<12fH', 0, 0, 0, *[c for i in t for c in v[i]], 0) for t in f)
def yasa(tur):
    with tempfile.TemporaryDirectory() as t:
        open(t + '/m.stl', 'wb').write(STL)
        p = json.load(open(P + 'oddiy.json')); p.update(sparse_infill_pattern=tur, sparse_infill_density='20%', brim_type='no_brim')
        json.dump(p, open(t + '/p.json', 'w'))
        subprocess.run([ORCA, '--datadir', t + '/d', '--load-settings', f'{P}printer.json;{t}/p.json', '--load-filaments', P + 'pla.json',
                        '--arrange', '0', '--slice', '0', '--outputdir', t, t + '/m.stl'], check=True, capture_output=True, timeout=50)
        x = y = z = 0; ich = False; yol = []; oxirgi = None
        for q in open(t + '/plate_1.gcode'):
            if q.startswith(';TYPE:'): ich = 'Sparse' in q
            elif q.startswith(';Z:'): z = float(q[3:])
            m = re.match(r'G1 (?:X(\S+))? ?(?:Y(\S+))?.*?(?:E(\S+))?\s*$', q.split(';')[0].rstrip() + '\n') if q.startswith('G1 ') else None
            if not m: continue
            nx, ny = float(m[1] or x), float(m[2] or y)
            if ich and 5.99 < z < 6.21 and m[3] and float(m[3]) > 0:
                a, b = (x - 114, y - 114), (nx - 114, ny - 114)
                yol.append(f'L{b[0]:.1f} {b[1]:.1f}' if oxirgi == a else f'M{a[0]:.1f} {a[1]:.1f}L{b[0]:.1f} {b[1]:.1f}'); oxirgi = b
            x, y = nx, ny
        assert yol, tur
        open(OUT + tur + '.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="{"".join(yol)}" fill="none" stroke="#000" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round"/></svg>')
        return tur, len(yol)
with ThreadPoolExecutor(4) as e:
    for r in e.map(yasa, TURLAR): print(*r)
