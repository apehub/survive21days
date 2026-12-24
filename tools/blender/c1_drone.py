"""C1 / Hummingbird. Run once with Blender -b --factory-startup --python-exit-code 1 -P tools/blender/c1_drone.py."""
import json
from math import cos, sin, pi
from pathlib import Path
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'art/review/chapter/drone.glb'
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from yardkit import ball, box, mesh, part, ring, rod

INK, GRAPHITE, STEEL = '1c2529', '384548', '879693'
FOREST, OLIVE, SAGE = '495744', '77805e', 'a5ac87'
BONE, BRASS = 'e9e5c3', 'dbac53'


def shell():
    # Clipped corners and a tapered nose. A dark gasket separates the two castings.
    def layer(z, w, nose, tail):
        return [(w*u, y, z) for u, y in ((-.55, nose), (.55, nose), (.89, nose+.023),
                (1, -.048), (.94, tail-.026), (.68, tail), (-.68, tail),
                (-.94, tail-.026), (-1, -.048), (-.89, nose+.023))]

    levels = [(-.048, .051, -.105, .127), (-.019, .073, -.126, .157),
              (.004, .078, -.139, .155), (.011, .078, -.139, .155),
              (.037, .073, -.131, .149), (.051, .052, -.100, .134)]
    for a, b, tint in zip(levels, levels[1:], (GRAPHITE, FOREST, INK, OLIVE, SAGE)):
        faces = [(i, (i+1) % 10, (i+1) % 10+10, i+10) for i in range(10)]
        mesh(layer(*a) + layer(*b), faces + [tuple(range(10)), tuple(range(10, 20))], tint)
    # Raised sliding battery, top latch, heat vent and front orientation chevrons.
    box((0, .043, .051), (.106, .177, .014), INK, .005)
    box((0, .046, .058), (.098, .166, .022), OLIVE, .009)
    box((0, .118, .067), (.049, .016, .008), FOREST, .003)
    box((0, .119, .071), (.032, .009, .005), BRASS)
    for i in range(4):
        box((0, .027+i*.017, .069), (.056-i*.004, .008, .003), GRAPHITE)
    for s in (-1, 1):
        box((s*.026, -.079, .052), (.055, .014, .004), BONE, rot=(0, 0, s*.37))
        box((s*.073, .012, .019), (.011, .045, .019), GRAPHITE, .004)
        box((s*.079, .012, .020), (.005, .031, .010), STEEL)
        rod((s*.032, .136, .011), (s*.045, .184, .046), .006, GRAPHITE, .004, n=7)
    box((0, -.137, .020), (.073, .017, .026), INK, .006)
    with part('lamp', (0, -.146, .022)) as lamp:
        box((0, -.146, .022), (.059, .009, .014), 'a3f4db', .004)
    light = lamp.data.materials[0].copy()
    light.name = 'Hummingbird_marker'
    bsdf = light.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Emission Color'].default_value = (.18, .74, .53, 1.)
    bsdf.inputs['Emission Strength'].default_value = .62
    lamp.data.materials[0] = light


def camera():
    # A U-shaped cradle with the pitch pivot at the centre of the lens housing.
    for s in (-1, 1):
        rod((s*.043, -.105, -.019), (s*.043, -.131, -.051), .011, FOREST, n=8)
        rod((s*.034, -.131, -.051), (s*.055, -.131, -.051), .015, GRAPHITE, n=10)
        rod((s*.055, -.131, -.051), (s*.057, -.131, -.051), .008, STEEL, n=8)
    with part('cameraPod', (0, -.131, -.051)):
        box((0, -.131, -.051), (.073, .060, .065), INK, .015)
        rod((0, -.152, -.051), (0, -.174, -.051), .031, GRAPHITE, .028, n=16)
        ring((0, -.174, -.051), .024, .003, STEEL, (pi/2, 0, 0))
        ball((0, -.174, -.051), (.022, .008, .022), '255a70', 16, 8)
        ball((0, -.180, -.051), (.013, .004, .013), '102a37', 12, 6)
        ball((-.007, -.183, -.043), (.005, .002, .004), '9aceda', 8, 4)


def propeller(x, y, spin, name):
    # Thin, twisted airfoil sections. Mirror the rake and pitch on adjacent motors.
    z = .078
    with part(name, (x, y, z)):
        for angle in (spin*1.00, spin*1.00+pi):
            def section(r, offset, half, lift):
                return [(x+r*cos(angle)-spin*(offset+u)*sin(angle),
                         y+r*sin(angle)+spin*(offset+u)*cos(angle), z+v)
                        for u, v in ((-half, -lift), (half, lift), (half, lift+.003), (-half, .003-lift))]

            stations = [(.008, 0, .006, .002), (.051, .004, .015, .005),
                        (.119, .001, .012, .002), (.134, -.003, .011, .002),
                        (.151, -.011, .006, .001)]
            for a, b, tint in zip(stations, stations[1:], (GRAPHITE, INK, BONE, GRAPHITE)):
                mesh(section(*a) + section(*b), [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4),
                     (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], tint)
        rod((x, y, z-.006), (x, y, z+.010), .020, GRAPHITE, .015, n=12)
        rod((x, y, z+.010), (x, y, z+.016), .010, STEEL, .008, n=6)


def arm(side, end):
    # Folding knuckle, outboard tapered spar, motor and rubber landing foot.
    x, y = side*.212, end*.220
    hx, hy = side*.068, end*.079
    rod((hx, hy, -.023), (hx, hy, .027), .031, FOREST, n=12)
    rod((hx, hy, .027), (hx, hy, .039), .025, OLIVE, .020, n=12)
    rod((hx, hy, .039), (hx, hy, .042), .012, STEEL, n=6)
    a, b = Vector((hx, hy, .005)), Vector((x, y, .024))
    rod(a, b, .022, OLIVE, .014, n=8)
    rod(a.lerp(b, .12), a.lerp(b, .22), .024, GRAPHITE, .023, n=8)
    rod(a.lerp(b, .64), a.lerp(b, .78), .019, BONE if end < 0 else FOREST, .018, n=8)
    rod((x, y, -.003), (x, y, .041), .017, FOREST, .031, n=12)
    rod((x, y, .041), (x, y, .061), .029, GRAPHITE, .027, n=12)
    rod((x, y, .061), (x, y, .066), .026, BRASS if end < 0 else STEEL, n=12)
    rod((x, y, .066), (x, y, .077), .016, INK, n=10)
    foot = (x*1.027, y*1.03, -.083)
    rod((x, y, .008), foot, .014, GRAPHITE, .008, n=8)
    rod(foot, (foot[0], foot[1], -.094), .012, INK, n=8)
    propeller(x, y, side*end, 'rotor' + ('F' if end < 0 else 'R') + ('L' if side < 0 else 'R'))


def build():
    policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
    assert policy['sample'] and policy['reviewOnly'] and not policy['externalGeneration'] and not policy['batch']
    assert (ROOT/'art/bible'/policy['brief']).is_file() and (ROOT/'art/prompts/c1-drone.md').is_file()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    with part('drone'):
        shell()
        camera()
        for side in (-1, 1):
            for end in (-1, 1):
                arm(side, end)
    bpy.context.view_layer.update()
    objects = bpy.context.scene.objects
    assert {o.name for o in objects} == {'drone', 'lamp', 'cameraPod', 'rotorFL', 'rotorFR', 'rotorRL', 'rotorRR'}
    points = [o.matrix_world @ v.co for o in objects for v in o.data.vertices]
    size = [round(max(p[i] for p in points)-min(p[i] for p in points), 4) for i in (0, 2, 1)]
    assert .64 < size[2] < .76 and .15 < size[1] < .22
    for o in objects:
        o.data.calc_loop_triangles()
        assert all(t.area > 1e-10 for t in o.data.loop_triangles), o.name
    OUT.parent.mkdir(exist_ok=True)
    result = bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True,
        export_cameras=False, export_lights=False, export_animations=False, export_vertex_color='ACTIVE',
        export_texcoords=False, export_materials='EXPORT', export_attributes=False, export_normals=True)
    assert 'FINISHED' in result
    print('c1_drone_v001', size, 'XYZ metres,', sum(len(o.data.loop_triangles) for o in objects),
          'triangles,', OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
