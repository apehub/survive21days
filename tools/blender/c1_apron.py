"""C1-R01 / D4-A. blender -b --factory-startup --python-exit-code 1 -P tools/blender/c1_apron.py"""
import json
import sys
from math import cos, hypot, pi, sin
from pathlib import Path
from random import Random

import bpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from yardkit import append, part

rng = Random(212409)
ROAD, TAR, OLD = '596265', '3c474d', 'c3c3ab'  # Match c1_clinic.street at the join.
DECK, JOINT, STEEL = '496264', '34484a', '738582'
WHITE, GOLD, INK = 'ebdfbb', 'efb556', '273a3c'


def patch(plan, color, y):
    # Plan is in world XZ metres. Keep every decal facing up after glTF conversion.
    assert -.018 <= y <= .016 and all(-12 <= x <= 12 and 12 <= z <= 28 for x, z in plan)
    if sum(x*v-z*u for (x, z), (u, v) in zip(plan, plan[1:]+plan[:1])) > 0:
        plan = plan[::-1]
    append([(x, -z, y) for x, z in plan], [tuple(range(len(plan)))], color, False)


def tile(x, z, w, d, color, y, angle=0):
    c, s = .5*cos(angle), .5*sin(angle)
    patch([(x+c*u-s*v, z+s*u+c*v) for u, v in ((-w, -d), (-w, d), (w, d), (w, -d))], color, y)


def line(a, b, width, color, y):
    x, z = a
    u, v = b
    k = .5*width/hypot(u-x, v-z)
    dx, dz = (z-v)*k, (u-x)*k
    patch([(x+dx, z+dz), (u+dx, v+dz), (u-dx, v-dz), (x-dx, z-dz)], color, y)


def grate(x, z):
    tile(x, z, 1.05, .39, STEEL, .004)
    tile(x, z, .98, .32, INK, .006)
    for i in range(-4, 5):
        tile(x+i*.095, z, .045, .32, '87948c', .008)


def paving():
    tile(0, 20, 24, 16, ROAD, -.018)
    # Continue the six original crosswalk bars at 0.84 m pitch into a flush dropped kerb.
    for z in (12.26, 13.10):
        patch([(-3.24, z-.22), (-1.71, z-.22), (-1.62, z-.12), (-1.58, z-.22),
               (-.51, z-.2), (-.55, z+.22), (-3.29, z+.19)], OLD, -.009)
        for _ in range(10):
            tile(rng.uniform(-3.2, -.58), z+rng.uniform(-.17, .17), rng.uniform(.05, .22), .04, ROAD, -.005)
    for x, w, drain in ((-7.8, 8.4, -7.86), (6, 12, 5.76)):
        tile(x, 13.88, w, .24, TAR, -.013)
        grate(drain, 13.85)
    for i in range(20):
        x = -11.4+i*1.2
        tile(x, 14, 1.17, .22, '9a987e' if -3.6 < x < 0 else 'abafa2', -.005)
    # Grey-green concrete, staggered pours with narrow bitumen joints, no raised seams.
    tile(0, 21, 24, 14, '586c6a', -.007)
    for j in range(4):
        edges = [-12, -8.4, -4.8, -1.2, 2.4] if j % 2 else [-12, -10.9, -6.4, -2.8, .8, 2.4]
        for a, b in zip(edges, edges[1:]):
            tile((a+b)/2, 15.6+j*3.2, b-a-.024, 3.174, rng.choice(('87958d', '838f88', '899790', '86928d')), 0)
    # A continuous load-bearing patch under the aircraft, bevelled at the street corners.
    patch([(1, 15.86), (2.55, 14.31), (10.45, 14.31), (12, 15.86), (12, 26.8), (1, 26.8)], DECK, .002)
    for x in (3.78, 9.22):
        tile(x, 20.55, .036, 12.48, JOINT, .003)
    for z in (17.38, 22.62):
        tile(6.5, z, 11, .034, JOINT, .003)
    for x in (5.43, 7.57):
        for j in range(5):
            tile(x+rng.uniform(-.12, .12), rng.uniform(19, 21), rng.uniform(.035, .10), rng.uniform(.9, 3),
                 '3d5558', .004, rng.uniform(-.03, .03))
    # Old repairs, braking scuffs and fine branches in the aggregate. Keep the crate position clear.
    patch([(-9.26, 22.8), (-6.6, 22.5), (-6.42, 23.42), (-7.18, 23.71), (-9.22, 23.52)], '778681', .001)
    for x in (-5.2, -3.68):
        track = [(x-.61, 12.06), (x-.69, 13.57), (x-.65, 14.37), (x-.36, 15.18), (x+.35, 16.1)]
        for i, (a, b) in enumerate(zip(track, track[1:])):
            for dx in (-.047, .047):
                line((a[0]+dx, a[1]), (b[0]+dx, b[1]), .062, ('4d595b', '4f595c', '6b7976', '7d8985')[i], .002)
    for x, z in ((-11.6, 15.3), (-10.8, 24.7), (-7.1, 19.9), (-2.1, 23.46), (1.18, 16.22), (8.73, 23.89)):
        for j in range(7):
            q = x+rng.uniform(.14, .4), z+rng.uniform(-.23, .23)
            line((x, z), q, .042-j*.004, JOINT, .005)
            if j in (2, 5):
                line((x, z), (x-.09, z+.32), .018, JOINT, .005)
            x, z = q


def bank():
    # An inset storm channel and an anchor row along the crest, not a fence or water plane.
    tile(0, 27.4, 24, 1.2, JOINT, -.002)
    tile(0, 27.02, 24, .33, INK, 0)
    for i in range(12):
        x = -11+2*i
        tile(x, 27.51, 1.972, .61, rng.choice(('84908a', '929a8e', '899488')), 0)
        tile(x, 27.23, 1.94, .052, 'b5b5a1', .002)
        for s in (-1, 1):
            u = x+s*.72
            tile(u, 27.5, .16, .16, JOINT, .003, pi/4)
            tile(u, 27.5, .087, .087, STEEL, .005, pi/4)
        if i in (0, 3, 4, 6, 9, 11):
            grate(x, 27.015)
            for j in range(3):
                u = x+rng.uniform(-.46, .46)
                patch([(u, 27.27), (u+.11, 27.27), (u+.02, rng.uniform(27.42, 27.76))], '886952', .002)
    # Water has left a broken silt line, with recessed tie-downs just inland.
    for i in range(24):
        x = -12+i
        z = rng.uniform(25.81, 26.55) if x < 1 else rng.uniform(26.29, 26.54)
        patch([(x, 26.79), (x+.1, z+.15), (x+.25, z+.22), (x+.63, z), (x+.84, z+.15),
               (x+1, 26.79)], '788577' if x < 1 else '455d59', .003)
    for x in (-9.5, -2.5, 2.4, 10.6):
        z = 25.6
        for r, paint, height in ((.46, JOINT, .004), (.384, STEEL, .006), (.31, INK, .008)):
            patch([(x+r*cos(j*pi/9), z+r*sin(j*pi/9)) for j in range(18)], paint, height)
        tile(x, z, .67, .103, '99a294', .01)
        for s in (-1, 1):
            tile(x+s*.24, z, .067, .2, 'a06b4f', .012)
    for x, z in ((-11, 26.7), (-5, 26.74), (11, 26.72), (-7.95, 13.5), (5.52, 13.56)):
        for _ in range(18):
            u, v = x+rng.uniform(-.73, .73), z+rng.uniform(-.2, .2)
            patch([(u-.09, v-.035), (u+.041, v+.071), (u+.093, v+.036), (u, v)],
                  rng.choice(('807558', 'ae8c50', '757c55', '76826f')), .009)


def stencil():
    # Four worn set-out corners only at the drop. No second H or condition-dependent UI.
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = -8+sx*1.52, 19+sz*1.36
            tile(x-sx*.36, z, .86, .14, 'c6c2a3', .006)
            tile(x, z-sz*.42, .14, .70, 'c6c2a3', .006)
            tile(x-sx*.18, z, .17, .05, '899790', .009)
    # Centreline is the rotor mast, not the midpoint of the long tail. The west break faces the queue.
    for i in range(96):
        if i in (11, 12, 35, 36, 59, 60, 83, 84) or 43 <= i <= 52 or 21 <= i <= 26 or 69 <= i <= 74:
            continue
        a, b = i*pi/48, (i+1)*pi/48
        patch([(6.5+r*cos(t), 20+r*sin(t)) for r, t in ((4.76, a), (5.04, a), (5.04, b), (4.76, b))], WHITE, .009)
        if rng.random() < .46:
            tile(6.5+4.95*cos(a), 20+4.95*sin(a), .095, rng.uniform(.04, .23), DECK, .012, a+.23)
    # A north-pointing split wedge and a stencil H with breaks on each side of the crossbar.
    tile(6.5, 20, 2.44, .48, WHITE, .009)
    for s in (-1, 1):
        patch([(6.5+s*x, z) for x, z in ((.04, 14.55), (.89, 15.38), (.51, 15.38), (.04, 15.01))], GOLD, .009)
        for dz in (-1, 1):
            tile(6.5+s*1.55, 20+dz*1.35, .47, 2.12, WHITE, .009)
            for _ in range(7):
                tile(6.5+s*1.55+rng.uniform(-.2, .2), 20+dz*rng.uniform(.39, 2.34), .055,
                     rng.uniform(.03, .22), DECK, .012, -.4)
        # Tail warning bands flank the boom instead of pointing people around it.
        x = 6.5+s*1.38
        tile(x, 25.65, 1.58, .78, INK, .007)
        for j in range(3):
            u = x+s*(j-1)*.44
            patch([(u+s*dx, z) for dx, z in ((-.27, 25.3), (-.04, 25.3), (.27, 26), (.04, 26))], 'd8a754', .009)


def approach():
    # Mitred bends: the narrow amber rails straddle a darker footway. Keep both targets unpainted.
    def edge(offset):
        k = offset*(2**.5-1)
        return [(-1.9+offset, 14.26), (-1.9+offset, 18.15-k), (-.05+k, 20-offset), (3.68, 20-offset)]

    def ribbon(a, b, color, y):
        patch(edge(a)+edge(b)[::-1], color, y)

    ribbon(-.98, .98, JOINT, .006)
    for s in (-1, 1):
        ribbon(s*.73, s*.88, GOLD, .008)
    for x, z, angle in ((-1.9, 15.62, pi/2), (-1.9, 17.05, pi/2), (-.98, 19.07, pi/4), (.94, 20, 0),
                        (2.53, 20, 0), (3.23, 20, 0)):
        c, s = cos(angle), sin(angle)
        patch([(x+u*c-v*s, z+u*s+v*c) for u, v in ((-.28, -.51), (.01, -.51), (.36, 0), (.01, .51),
               (-.28, .51), (.06, 0))], GOLD if x > 2 else WHITE, .009)
    for _ in range(32):
        x, z = rng.choice(((-1.9+rng.choice((-.81, .81)), rng.uniform(14.4, 17.8)),
                           (rng.uniform(.38, 3.46), 20+rng.choice((-.81, .81)))))
        tile(x, z, rng.uniform(.04, .13), .038, JOINT, .012, .64)


policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
assert policy['sample'] and policy['reviewOnly'] and not policy['externalGeneration'] and not policy['batch']
assert (ROOT/'art/prompts/c1-apron.md').is_file() and (ROOT/'art/bible'/policy['brief']).is_file()
assert bpy.app.version == (5, 2, 1), bpy.app.version_string
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = 'METRIC'
with part('apron'):
    paving()
    for detail in (bank, stencil, approach):
        with part(detail.__name__):
            detail()
bpy.context.view_layer.update()
out = ROOT/'art/review/chapter/apron.glb'
result = bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True,
    export_cameras=False, export_lights=False, export_animations=False, export_vertex_color='ACTIVE',
    export_texcoords=False, export_materials='EXPORT', export_attributes=False, export_normals=True)
assert 'FINISHED' in result
print('C1 apron', bpy.app.version_string, out.stat().st_size, 'bytes', len(bpy.context.scene.objects), 'nodes',
      sum(len(p.vertices)-2 for o in bpy.context.scene.objects for p in o.data.polygons), 'triangles')
