#!/usr/bin/env python3
"""Creality Print ichidagi SPARKX i7 profillarini merosi bilan yoyib, Resources/profil ga yozadi.
Faqat profillarni yangilash kerak bo'lganda ishlatiladi."""
import glob, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SYS = os.path.expanduser('~/Library/Application Support/Creality/Creality Print/7.3/system/Creality')
OUT = os.path.join(ROOT, 'Resources/profil')
ix = {}
for f in glob.glob(SYS + '/**/*.json', recursive=True):
    try: j = json.load(open(f))
    except ValueError: continue
    if isinstance(j, dict) and 'name' in j: ix[(f[len(SYS)+1:].split('/')[0], j['name'])] = j
def yoy(tur, nom):
    j = ix[(tur, nom)]
    asos = yoy(tur, j['inherits']) if j.get('inherits') else {}
    return {**asos, **j}
def yoz(fayl, tur, nom, yangi):
    d = yoy(tur, nom)
    for k in ('inherits', 'setting_id', 'filament_id', 'compatible_printers', 'compatible_printers_condition',
              'compatible_prints', 'compatible_prints_condition', 'instantiation'): d.pop(k, None)
    if tur == 'machine':
        # Orca'da flush_length_5 yo'q (4 tagacha), o'sha blok olib tashlanadi
        g = d['change_filament_gcode']
        g = g.replace('{if flush_length_5 < 1}\nM104 S[new_filament_temp]\n{endif}', 'M104 S[new_filament_temp]')
        i = g.index('{if flush_length_5 > 1}'); d['change_filament_gcode'] = g[:i] + g[g.index('{endif}', i) + 8:]
        # Zavod kodi soploni Z=-0.1 ga tushirardi (0.2-0.3), forumdagi tuzatish: 0.2-0.1
        assert 'G1 X-1 Z-0.3' in d['machine_start_gcode']
        d['machine_start_gcode'] = d['machine_start_gcode'].replace('G1 X-1 Z-0.3', 'G1 X-1 Z-0.1')
    if tur == 'process':
        d['curr_bed_type'] = 'Textured PEI Plate'   # aks holda Orca Cool Plate deb, stolni 50° qiladi
        d['timelapse_type'] = '0'
    d.update(type=tur, name=yangi, **{'from': 'User'})
    json.dump(d, open(os.path.join(OUT, fayl), 'w'), ensure_ascii=False, indent=1, sort_keys=True)
    print(fayl, len(d))
P = 'SPARKX i7 0.4 nozzle'
yoz('printer.json', 'machine', P, P)
for k, n in dict(pla='Generic PLA', petg='Generic PETG', tpu='Generic TPU', abs='CR-ABS').items():
    yoz(k + '.json', 'filament', f'{n} @{P}', k.upper())
for k, n in dict(tez='0.28mm Standard', oddiy='0.20mm Standard', chiroyli='0.12mm Fine', mustahkam='0.20mm Strength').items():
    yoz(k + '.json', 'process', f'{n} @{P}', k)
