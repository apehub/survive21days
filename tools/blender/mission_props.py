"""Salt Bay PROPS-A. blender -b --factory-startup --python-exit-code 1 -P tools/blender/mission_props.py"""
import json
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'art/review/props'
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from yardkit import append, ball, box, mesh, part, ring, rod
from depot import _press as press, INK, RECESS, IRON, EDGE, COPPER, BRASS, TEAL, PATINA

MILK, WHITE, GOLD, ORANGE = 'eedfc0', 'fff2d4', 'ffc344', 'e86a33'
NAVY, BLUE, LAGOON, ICE = '183556', '2867cc', '31bfff', '8df6ff'
PITCH = .52


def panel():
    # Two trestles share the battery trunk and a fixed axle. Keep the folding
    # leaf in its own batch, with the pivot below the face, not at floor level.
    axis = Vector((0, 0, .76))
    box((0, 0, .227), (1.117, .602, .31), TEAL, .043)
    box((0, 0, .351), (1.132, .643, .079), INK, .019)
    box((0, 0, .403), (1.125, .658, .075), PATINA, .022)
    rod((-.759, 0, axis.z), (.759, 0, axis.z), .062, INK, n=12)
    for s in (-1, 1):
        x = .567*s
        box((x, 0, .094), (.178, 1.151, .12), IRON, .021)
        for t in (-1, 1):
            box((x, t*.48, .052), (.225, .247, .104), INK, .02)
            box((x, t*.48, .115), (.191, .194, .087), COPPER, .012)
            rod((x, t*.406, .124), (x, 0, .755), .071, EDGE, .061, n=8)
            rod((x, t*.33, .244), (x, t*.198, .449), .077, TEAL, n=8)
            rod((x+s*.042, t*.476, .124), (x+s*.112, t*.476, .124), .037, BRASS, n=6)
        rod((x-s*.061, 0, .76), (x+s*.08, 0, .76), .112, IRON, n=14)
        rod((x+s*.071, 0, .76), (x+s*.12, 0, .76), .08, BRASS, n=12)
        rod((x+s*.114, 0, .76), (x+s*.132, 0, .76), .042, INK, n=6)
        box((s*.353, 0, .225), (.066, .652, .365), INK, .01)
        box((s*.353, -.339, .29), (.092, .039, .121), BRASS, .011)
        box((0, s*.31, .215), (.48, .028, .152), INK, .01)
        for j in range(5):
            box(((j-2)*.08, s*.326, .215), (.033, .013, .108), EDGE, rot=(0, -.34, 0))

    with part('panelLeaf', axis):
        tilt = Matrix.Rotation(PITCH, 3, 'X')

        def at(x, y, z):
            return axis + tilt @ Vector((x, y, z))

        def slab(x, y, z, size, color, bevel=0):
            box(at(x, y, z), size, color, bevel, (PITCH, 0, 0))

        slab(0, .11, .167, (1.812, 1.204, .095), IRON, .029)
        slab(0, .11, .218, (1.823, 1.216, .066), MILK, .018)
        slab(0, .11, .251, (1.713, 1.117, .019), NAVY)
        slab(0, .11, .261, (1.659, 1.066, .008), '85b5cf')
        for s in (-1, 1):
            slab(s*.332, .11, .098, (.087, 1.105, .077), EDGE, .011)
            slab(s*.332, 0, .028, (.146, .177, .171), TEAL, .024)
            for t in (-1, 1):
                slab(s*.827, .11+t*.565, .209, (.197, .109, .134), ORANGE, .018)
                rod(at(s*.856, .11+t*.564, .269), at(s*.856, .11+t*.564, .284), .025, INK, n=6)
                slab(s*.529, .11+t*.43, .106, (.688, .08, .052), TEAL)
        # Chamfered blue wafers. The reflected stripe travels diagonally across
        # several cells, but never obscures the lighter separating grid.
        for i in range(-2, 3):
            for j in range(-1, 2):
                x, y = i*.332, .11+j*.355
                tint = ('204078', '305491', '3764a2')[(i-j) % 3]
                corners = ((-.155, -.136), (-.125, -.166), (.125, -.166), (.155, -.136),
                           (.155, .136), (.125, .166), (-.125, .166), (-.155, .136))
                press([at(x+u, y+v, .273) for u, v in corners], tilt @ Vector((0, 0, -.012)), tint)
                if i == j-1 or (i == 2 and j == 0):
                    pts = [at(x+u, y+v, .276) for u, v in
                           ((-.15, -.136), (-.066, -.16), (.151, .131), (.066, .16))]
                    append(pts, [(0, 1, 2, 3)], '5285b6', False)
                slab(x, y, .278, (.009, .322, .003), '86acc6')


def dish():
    center = Vector((-.221, .06, 1.487))
    angle = .775
    tilt = Matrix.Rotation(angle, 3, 'X')

    def surface(r, a, dz=0):
        return center + tilt @ Vector((r*cos(a), r*sin(a), .526*r*r+dz))

    # Real concave front and convex back. Alternate enamel on the pressed petals.
    for i in range(20):
        a, b = i*tau/20, (i+1)*tau/20
        for dz, color in ((0, MILK if i % 4 else WHITE), (-.052, TEAL)):
            rings = (.078, .236, .391, .543)
            pts = [surface(r, u, dz) for r in rings for u in (a, b)]
            faces = [(k, k+2, k+3, k+1) for k in (0, 2, 4)]
            append(pts, [f[::-1] if dz else f for f in faces], color, False)
        if i % 4 == 0:
            for lo, hi in ((.09, .34), (.34, .54)):
                rod(surface(lo, a, -.063), surface(hi, a, -.063), .024, PATINA, n=6)
    ring(surface(0, 0, .127), .54, .035, ORANGE, (angle, 0, 0), 32)
    rod(surface(0, 0, -.148), surface(0, 0, .033), .157, IRON, .106, n=16)
    head = surface(0, 0, .479)
    for i in range(3):
        rod(surface(.457, tau*i/3+pi/2), head, .017, IRON, n=6)
    rod(surface(0, 0, .422), head, .071, INK, .083, n=12)
    rod(head, surface(0, 0, .574), .078, GOLD, .059, n=12)
    ball(surface(0, 0, .566), (.057, .057, .057), ORANGE, 8, 5)
    # Short geared cradle below and behind the dish.
    rod((-.221, .145, .997), (-.221, .145, 1.41), .111, IRON, .088, n=10)
    rod((-.221, .145, 1.004), (-.221, .145, 1.139), .172, COPPER, .12, n=12)
    rod((-.4, .145, 1.378), (-.042, .145, 1.378), .092, BRASS, n=12)


def radio():
    box((0, 0, .513), (1.466, .841, .876), TEAL, .081)
    box((0, 0, .156), (1.49, .884, .124), IRON, .029)
    box((0, 0, .923), (1.506, .883, .112), INK, .035)
    box((0, 0, .986), (1.499, .886, .091), PATINA, .036)
    for s in (-1, 1):
        x = s*.649
        box((x, 0, .097), (.259, .932, .194), INK, .035)
        box((x, 0, .626), (.089, .92, .828), IRON, .016)
        box((x, -.471, .748), (.124, .041, .174), COPPER, .01)
        box((x, -.499, .776), (.097, .039, .085), BRASS, .009)
        # Side carry grips and ventilation recesses on the rear face.
        for t in (-1, 1):
            rod((s*.707, t*.236, .681), (s*.823, t*.236, .681), .047, EDGE, n=8)
        rod((s*.819, -.266, .681), (s*.819, .266, .681), .049, INK, n=10)
        rod((s*.819, -.141, .681), (s*.819, .141, .681), .056, BRASS, n=10)
        box((s*.293, .426, .533), (.493, .032, .468), INK, .015)
        for j in range(5):
            box((s*.293, .451, .36+j*.088), (.46, .052, .039), EDGE, rot=(.44, 0, 0))
    # Tinted glass and a waved trace, a bank of dials and speaker grille.
    box((0, -.425, .541), (1.138, .083, .668), MILK, .037)
    box((-.166, -.472, .65), (.693, .057, .337), INK, .022)
    box((-.166, -.505, .65), (.616, .023, .259), '13454f', .011)
    for x in (-.413, -.184, .045):
        rod((x, -.464, .343), (x, -.542, .343), .086, IRON, .074, n=12)
        rod((x, -.539, .343), (x, -.565, .343), .069, BRASS, n=12)
        box((x, -.565, .383), (.02, .012, .049), INK)
    for i in range(6):
        box((.366, -.47, .32+i*.058), (.288, .035, .032), INK)
    box((.367, -.471, .742), (.297, .037, .116), INK, .014)
    dish()
    rod((.573, .209, 1.026), (.573, .209, 1.174), .102, NAVY, .065)
    rod((.573, .209, 1.173), (.683, .267, 2.182), .037, EDGE, .018, n=8)
    for i in range(4):
        ring((.574+.008*i, .211+.004*i, 1.177+.071*i), .041, .016, INK, n=8)
    ball((.683, .267, 2.182), (.052, .052, .067), ORANGE, 10, 6)
    rod((.422, -.186, 1.027), (.422, -.186, 1.104), .115, INK, n=12)
    with part('radioSignal'):
        mint = '92ffcb'
        wave = ((-.431, .628), (-.335, .628), (-.285, .706), (-.191, .56),
                (-.128, .737), (-.076, .63), (.084, .63))
        for (x, z), (u, v) in zip(wave, wave[1:]):
            rod((x, -.527, z), (u, -.527, v), .018, mint, n=6)
        for i in range(3):
            box((.283+i*.087, -.5, .744), (.051, .036, .063), GOLD if i == 2 else mint)
        ball((.422, -.186, 1.106), (.093, .093, .123), mint, 12, 6)


def cord(z, dip):
    # Continuous stylised arc with a brighter upper ridge at oblique views.
    for k in range(8):
        pts = []
        for i in range(13):
            u = i/6-1
            for angle in (k*pi/4, (k+1)*pi/4):
                pts.append((.628*u, .038*cos(angle), z-dip*(1-u*u)+.038*sin(angle)))
        color = (LAGOON, ICE, ICE, LAGOON, BLUE, NAVY, NAVY, BLUE)[k]
        append(pts, [(i, i+1, i+3, i+2) for i in range(0, 24, 2)], color, False)


def coil():
    for s in (-1, 1):
        x = s*.687
        box((x, 0, .076), (.405, .576, .152), INK, .031)
        box((x, 0, .161), (.364, .547, .137), BLUE, .022)
        rod((x, 0, .209), (x, 0, .334), .198, NAVY, .142, n=8)
        rod((x, 0, .299), (x, 0, 1.18), .135, BLUE, .119, n=8)
        for t in (-1, 1):
            box((x, t*.124, .725), (.066, .029, .819), LAGOON, .006)
            rod((x, t*.214, .227), (x, t*.214, .254), .038, BRASS, n=6)
        for z in (.392, .708, 1.024):
            rod((x, 0, z-.051), (x, 0, z+.052), .155, NAVY, n=10)
            rod((x, 0, z+.019), (x, 0, z+.044), .161, LAGOON, n=10)
        rod((x, 0, 1.132), (x, 0, 1.221), .128, NAVY, .171, n=12)
        rod((x, 0, 1.209), (x, 0, 1.304), .17, LAGOON, .102, n=12)
        ring((x, 0, 1.221), .163, .019, ICE, n=12)
        ball((x, 0, 1.301), (.093, .093, .069), ICE, 12, 5)
    for z, dip in ((.392, .067), (.708, .119), (1.024, .087)):
        cord(z, dip)
    # A yellow enamel pendant facing either side of the approach.
    box((0, 0, .626), (.458, .103, .458), INK, .028, (0, pi/4, 0))
    for s in (-1, 1):
        box((0, s*.058, .626), (.384, .029, .384), GOLD, .012, (0, pi/4, 0))
        press([(-s*x, s*.078, .626+z) for x, z in
               ((-.026, .161), (.063, .161), (.004, .038), (.105, .038),
                (-.046, -.177), (-.008, -.018), (-.103, -.018))], (0, -s*.01, 0), INK)
        rod((0, s*.032, .847), (0, s*.032, .963), .024, BRASS, n=8)


def mine():
    # A low-relief map glyph only. Eight inset arrows surround a comic starburst.
    rod((0, 0, 0), (0, 0, .073), .484, RECESS, .459, n=32)
    rod((0, 0, .069), (0, 0, .11), .417, '73373b', .37, n=32)
    rod((0, 0, .107), (0, 0, .134), .265, INK, .243, n=24)
    for i in range(8):
        a = i*pi/4

        def petal(r, v, z):
            return (r*cos(a)-v*sin(a), r*sin(a)+v*cos(a), z)

        arc = [(r*cos(a+j*pi/32), r*sin(a+j*pi/32), .097)
               for r, steps in ((.443, range(-3, 4)), (.38, range(3, -4, -1))) for j in steps]
        press(arc, (0, 0, -.042), GOLD if i % 2 else ORANGE)
        verts = ((.252, 0), (.346, -.109), (.392, -.109), (.332, 0), (.392, .109), (.346, .109))
        press([petal(r, u, .127) for r, u in verts], (0, 0, -.049), 'f96239' if i % 2 else WHITE)
        if not i % 2:
            press([petal(r, u, .105) for r, u in
                   ((.405, -.064), (.472, -.095), (.5, -.06), (.5, .06), (.472, .095), (.405, .064))],
                  (0, 0, -.069), 'f96239')
    star = [(r*cos(i*pi/8), r*sin(i*pi/8), .155) for i in range(16)
            for r in ((.22 if i % 4 == 0 else .165) if not i % 2 else .092,)]
    press(star, (0, 0, -.024), GOLD)
    box((0, 0, .158), (.094, .094, .017), WHITE, .006, (0, 0, pi/4))


def build():
    policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
    assert policy['sample'] and policy['reviewOnly'] and not policy['externalGeneration'] and not policy['batch']
    assert (ROOT/'art/bible'/policy['brief']).is_file() and (ROOT/'art/prompts/mission-props.md').is_file()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    report = {'id': 'props-a-v001', 'status': 'review-only', 'date': '2026-12-23',
              'source': '../../../tools/blender/mission_props.py', 'brief': '../../prompts/mission-props.md',
              'blender': bpy.app.version_string, 'forward': '+Z', 'up': '+Y', 'origin': [0, 0, 0],
              'folded': {'panelLeaf.rotation.x': -PITCH}, 'offline': {'radioSignal.visible': False}, 'assets': {}}
    for builder in (panel, radio, coil, mine):
        with part(builder.__name__) as root:
            builder()
        bpy.context.view_layer.update()
        objects = [root, *root.children_recursive]
        pts = [o.matrix_world @ v.co for o in objects for v in o.data.vertices]
        size = [round(max(p[i] for p in pts)-min(p[i] for p in pts), 4) for i in (0, 2, 1)]
        floor = min(p.z for p in pts)
        colors = {tuple(round(255*c) for c in v.color_srgb[:3])
                  for o in objects for v in o.data.color_attributes['Tint'].data}
        assert root.location.length == 0 and abs(floor) < .0001 and len(colors) >= 7
        assert size[0] == 1 if builder is mine else 1.65 <= size[0] <= 1.88
        report['assets'][root.name] = {'sizeXYZ': size, 'floor': round(floor, 4), 'colors': len(colors),
            'triangles': sum(len(p.vertices)-2 for o in objects for p in o.data.polygons),
            'nodes': sorted(o.name for o in objects)}
    OUT.mkdir(exist_ok=True)
    file = OUT/'props.glb'
    result = bpy.ops.export_scene.gltf(filepath=str(file), export_format='GLB', export_yup=True,
        export_cameras=False, export_lights=False, export_animations=False, export_vertex_color='ACTIVE',
        export_texcoords=False, export_materials='EXPORT', export_attributes=False, export_normals=True)
    assert 'FINISHED' in result
    report['bytes'] = file.stat().st_size
    (OUT/'review.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
    print('PROPS-A', report)


if __name__ == '__main__':
    build()
