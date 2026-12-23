"""REFUGE-A: one reusable porch, in depot-local coordinates. No third party models."""
import sys
import json
from pathlib import Path
from math import pi
import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from yardkit import part, box, rod, ring

OUT = HERE.parents[1] / 'art/review/props'
TIMBER = ['95613f', 'ac7850', 'b88658', '9e6743']
DARK, STEEL, MOSS, EDGE = '303c40', '4b625e', '608079', '84a397'
GOLD, MILK = 'f9ab47', 'ffe6a5'


def slat(x, d, h, w, depth, height, paint, bevel=0, angle=0):
    box((x, -d, h), (w, depth, height), paint, bevel, (0, angle, 0))


def fence(side):
    x = 2.22 * side
    for i in range(4):
        slat(x, 3.27, .24 + i*.36, .14, 4.28, .352, [DARK, STEEL, MOSS, STEEL][i], .012)
    for i, d in enumerate([1.25, 2.57, 3.99, 5.38]):
        slat(x, d, .81, .22, .19, 1.62, TIMBER[i], .018)
        slat(x, d, 1.64, .26, .23, .08, DARK, .014)
    slat(x, 3.29, 1.51, .21, 4.24, .095, EDGE, .02)
    slat(side*1.97, 1.26, .78, .7, .14, 1.55, STEEL)
    for i in range(4):
        slat(1.6*side, 5.4, .18+i*.305, 1.22, .145, .29, TIMBER[(i+side)%4], .012)
    slat(1.6*side, 5.4, 1.26, 1.3, .19, .1, MILK, .014)
    slat(1.04*side, 5.4, .8, .17, .2, 1.6, DARK, .02)
    for h in [.25, 1.05]:
        slat(1.61*side, 5.49, h, 1.16, .05, .072, STEEL)
    with part('slideL' if side < 0 else 'slideR', (0, -5.4, 0)):
        slat(.51*side, 5.58, .707, 1.012, .098, 1.246, STEEL, .018)
        for i in range(5):
            slat((.115+.196*i)*side, 5.64, .705, .174, .05, 1.06, [MOSS, EDGE, MOSS, STEEL, MOSS][i], .01)
        slat(.505*side, 5.69, .693, 1.23, .047, .132, MILK, .014, -.75*side)
        for h in [.12, 1.29]:
            slat(.508*side, 5.65, h, 1.015, .14, .107, DARK, .014)
            for x in [.1, .91]:
                rod((x*side, -5.71, h), (x*side, -5.75, h), .031, EDGE, n=7)
        slat(.125*side, 5.73, .78, .065, .082, .345, GOLD, .019)


def supplies():
    for i, (x, h) in enumerate([(-1.96, .19), (-1.59, .19), (-1.78, .5)]):
        d = 4.89-i*.085
        rod((x, -3.26, h), (x, -d, h), .188, TIMBER[i], n=11)
        rod((x, -d, h), (x, -d-.016, h), .153, 'eac085', n=11)
        rod((x, -d-.015, h), (x, -d-.02, h), .073, 'c38a52', n=10)
    x, d = 1.777, 4.4
    rod((x, -d, .006), (x, -d, .96), .324, '3a8195', .337, n=16)
    for h in [.1, .52, .93]:
        ring((x, -d, h), .334, .026, DARK)
    rod((x-.17, -d, .96), (x-.17, -d, 1.015), .061, MILK)
    slat(x, 3.42, .29, .62, .76, .58, TIMBER[1], .026)
    for z in [3.18, 3.67]:
        slat(x, z, .304, .636, .075, .605, STEEL, .009)
    # Tin shade over a warm hurricane lantern on the hinge post.
    x, d = -1.04, 5.4
    rod((x, -d, 1.57), (x, -d, 1.96), .125, MILK, n=10)
    rod((x, -d, 1.95), (x, -d, 2.09), .211, 'ad5835', .078, n=10)
    ring((x, -d, 1.64), .138, .018, GOLD)


bpy.ops.wm.read_factory_settings(use_empty=True)
with part('refuge') as root:
    slat(0, 3.47, .022, 4.39, 3.965, .044, '806956')
    for i in range(15):
        slat(0, 1.65+i*.25, .049, 4.33, .237, .018, ['806957', '8f7660', '92785d'][i%3])
    slat(0, 5.57, .037, 4.52, .245, .074, DARK, .011)
    fence(-1)
    fence(1)
    supplies()

bpy.context.view_layer.update()
nodes = [root, *root.children_recursive]
vertices = [o.matrix_world @ v.co for o in nodes for v in o.data.vertices]
size = [round(max(p[i] for p in vertices)-min(p[i] for p in vertices), 4) for i in (0, 2, 1)]
assert abs(min(p.z for p in vertices)) < .001 and 4.6 < size[0] < 4.8
assert len(nodes) == 3 and all(o.data.color_attributes.active_color.name == 'Tint' for o in nodes)
file = OUT / 'refuge.glb'
result = bpy.ops.export_scene.gltf(filepath=str(file), export_format='GLB', export_yup=True,
    export_cameras=False, export_lights=False, export_animations=False, export_vertex_color='ACTIVE',
    export_texcoords=False, export_materials='EXPORT', export_attributes=False, export_normals=True)
assert 'FINISHED' in result
report = dict(id='REFUGE-A', date='2026-12-23', authoring='local Blender '+bpy.app.version_string,
              reviewOnly=True, source='tools/blender/mission_refuge.py', brief='art/prompts/mission-props.md',
              sizeXYZ=size, origin='depot footing', facing='+Z', gateZ=5.4, travelX=1.04,
              nodes=sorted(o.name for o in nodes), bytes=file.stat().st_size,
              triangles=sum(len(p.vertices)-2 for o in nodes for p in o.data.polygons))
(OUT/'refuge.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
print(report)
