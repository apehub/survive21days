"""Salt Bay / FLIGHT-A. blender -b --factory-startup --python-exit-code 1 -P tools/blender/mission_flight.py"""
import json
import sys
from math import sin, cos, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'art/review/flight'
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from yardkit import append, ball, box, mesh, part, ring, rod

INK, NAVY, SEA = '182531', '224459', '376a7d'
IRON, EDGE, RUBBER = '485963', '9baca8', '22292e'
GLASS, SKY, GLINT = '275369', '427e91', '87b8ba'
ORANGE, SHADE, PEEL = 'e7632b', 'aa4126', 'f48a35'
MILK, CANVAS, GOLD = 'f8ecd0', 'd1bd97', 'fcba42'


def press(profile, shift, color):
    """Thin, solid parts cut from a plan or an elevation."""
    n = len(profile)
    sides = [(i, (i+1) % n, (i+1) % n+n, i+n) for i in range(n)]
    mesh(list(profile) + [Vector(p)+Vector(shift) for p in profile],
         [tuple(range(n)), tuple(range(n, 2*n))] + sides, color)


def tube(sections, color, x=0, count=12):
    # Fore-aft elliptical stations: y, z, width radius, height radius.
    points = [(x+rx*cos(a*tau/count), y, z+rz*sin(a*tau/count))
              for y, z, rx, rz in sections for a in range(count)]
    n = len(points)
    edges = []
    for i in range(n-count):
        j = i+1 if (i+1) % count else i+1-count
        edges.append((i, i+count, j+count, j))
    append(points, edges + [tuple(range(count)), tuple(reversed(range(n-count, n)))], color, True)


def hull():
    # Vary the section at the nose and the tail, leaving parallel jambs in the middle.
    # The forward stations slope back into the canopy; the rear ones rise into the boom.
    def frame(s, z, half, front, back):
        return [Vector((s*x, y, z)) for x, y in (
            (0, front), (half*.57, front+.064), (half*.87, front+.29),
            (half, min(front+.79, -.85)), (half, -.72), (half, .74), (half, 1.22),
            (.88*half, 1.22+(back-1.22)*.56), (.59*half, back-.048), (0, back))]

    # z / half beam / bow / stern / paint above this waterline
    stations = [(.46, .61, -1.94, 1.38, NAVY), (.57, .84, -2.36, 1.48, NAVY),
                (.87, 1.04, -2.65, 1.74, SEA), (1.04, 1.04, -2.74, 1.9, ORANGE),
                (1.28, 1.04, -2.78, 2.04, MILK), (1.51, 1.04, -2.73, 2.12, MILK),
                (2.36, 1.04, -1.98, 2.09, ORANGE), (2.47, 1, -1.84, 1.93, ORANGE),
                (2.64, .84, -1.59, 1.64, PEEL), (2.7, .58, -1.33, 1.36, ORANGE)]
    for s in (-1, 1):
        rows = [frame(s, *station[:4]) for station in stations]
        for r, (low, high) in enumerate(zip(rows, rows[1:])):
            for j in range(len(low)-1):
                if j == 4 and 2 <= r < 6:  # cut all the way through the real doorways
                    continue
                a, b, c, d = low[j], low[j+1], high[j+1], high[j]
                pane = r == 5 and j <= 3
                tint = (SKY, GLASS, '33677c', GLASS)[j] if pane else stations[r][-1]
                append([a, b, c, d], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], tint, False)
                if not pane:
                    continue
                for p, q in ((a, b), (d, c)):
                    rod(p, q, .045, INK, n=7)
                if j or s > 0:
                    rod(a, d, .043, INK, n=7)
                if j == 3:
                    rod(b, c, .05, MILK, n=7)
                if j < 3:
                    # Painted reflections follow the raked planes, not the camera.
                    outward = (b-a).cross(d-a).normalized()*s
                    for k, w in ((.14, .17), (.38, .045)):
                        pts = [a+(b-a)*u+(d-a)*v+outward*.008 for u, v in
                               ((k, .12), (k+w, .12), (k+w+.3, .91), (k+.3, .91))]
                        append(pts, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], GLINT if j == 0 else SKY, False)
        for row, up in ((rows[0], False), (rows[-1], True)):
            # Fan from the keel, so Blender never triangulates three collinear jambs.
            faces = [(i, i+1, len(row)) for i in range(len(row)-1)]
            if up != (s > 0):
                faces = [tuple(reversed(face)) for face in faces]
            append(row+[(0, 0, row[0].z)], faces, ORANGE if up else NAVY, False)
        # Rubber seals, swept wipers and side handles.
        rod((s*.49, -2.72, 1.51), (s*.15, -2.48, 1.84), .019, INK, n=6)
        rod((s*.105, -2.59, 1.71), (s*.23, -2.31, 2.04), .025, IRON, n=6)
        rod((s*1.067, -1.22, 1.385), (s*1.067, -.99, 1.385), .031, INK, n=6)
        for y in (-1.51, -1.39, -1.27):
            box((s*1.049, y, 1.16), (.022, .043, .16), MILK, rot=(-.46, 0, 0))
        # Rear round light with retaining rim and a small stowage fairing below.
        rod((s*1.03, .998, 1.94), (s*1.07, .998, 1.94), .189, NAVY, n=16)
        rod((s*1.065, .998, 1.94), (s*1.075, .998, 1.94), .146, SKY, n=16)
        box((s*1.074, .96, 1.98), (.012, .052, .139), GLINT, rot=(-.45, 0, 0))
        for i in range(4):
            box((s*1.046, 1.055, 1.32+i*.068), (.024, .248, .038), IRON)
        # Eyelets and chipped paint concentrated at the sill.
        for y, z in ((-1.6, 1.09), (-.83, 1.16), (1.08, 1.17)):
            press([(s*1.048, y+u, z+v) for u, v in
                   ((-.1, .03), (.01, .011), (.097, .044), (.069, -.019), (-.03, -.013))],
                  (-s*.018, 0, 0), CANVAS)
    # Chin scanner and two recessed running lights.
    ball((0, -2.605, .914), (.302, .258, .25), IRON)
    rod((0, -2.75, .89), (0, -2.877, .84), .173, INK, .157, n=14)
    rod((0, -2.875, .84), (0, -2.89, .834), .127, 'ffdf8d', n=14)
    for s in (-1, 1):
        ball((s*.52, -2.698, 1.224), (.135, .088, .088), INK, 10, 6)
        ball((s*.52, -2.738, 1.238), (.104, .069, .054), MILK, 10, 6)


def doors():
    # Threshold, inner bulkhead, folding jump seats and webbing visible at pickup.
    box((0, .01, .85), (2.18, 1.48, .092), IRON)
    box((.27, .01, 1.62), (.06, 1.46, 1.5), INK)
    for y in (-.718, .737):
        box((.655, y, 1.61), (.83, .055, 1.49), NAVY)
    for y in (-.335, .34):
        box((.32, y, 1.535), (.16, .56, .55), SEA, .066)
        box((.46, y, 1.213), (.39, .57, .12), IRON, .045)
        for t in (-1, 1):
            rod((.38, y+t*.19, 1.84), (.426, y+t*.05, 1.34), .027, GOLD, n=6)
    for s in (-1, 1):
        box((s*1.089, .34, 2.383), (.134, 2.26, .085), INK, .017)
        box((s*1.094, .34, 2.426), (.14, 2.29, .045), PEEL)
        box((s*1.105, .32, .865), (.185, 2.24, .067), NAVY)
        box((s*1.175, .014, .903), (.058, 1.45, .047), GOLD)
        if s == 1:
            with part('hatch', (1.098, .01, 1.6)):
                hatch(s)
        else:
            hatch(s)


def hatch(s):
    box((s*1.098, .01, 1.616), (.109, 1.494, 1.475), MILK, .044)
    box((s*1.155, .01, 1.161), (.026, 1.48, .242), ORANGE)
    box((s*1.153, .01, .968), (.025, 1.476, .144), SEA)
    # Rounded rectangular gasket, inset armoured glass, centre mullion.
    for x, w, h, tint in ((1.159, 1.245, .687, INK), (1.174, 1.13, .572, GLASS)):
        a, b = w/2, h/2
        press([(s*x, .01+u, 1.924+v) for u, v in ((-a, -b+.07), (-a+.07, -b),
               (a-.07, -b), (a, -b+.07), (a, b-.07), (a-.07, b), (-a+.07, b), (-a, b-.07))],
              (-s*.021, 0, 0), tint)
    for dy in (-.51, .085):
        press([(s*1.181, dy+u, z) for u, z in ((0, 1.65), (.154, 1.65), (.42, 2.2), (.2, 2.2))],
              (-s*.013, 0, 0), SKY)
    box((s*1.183, .01, 1.926), (.04, .065, .64), INK)
    box((s*1.167, -.52, 1.411), (.047, .24, .096), IRON)
    box((s*1.195, -.526, 1.421), (.052, .175, .043), GOLD)
    for dy in (-.46, -.205, .05):
        press([(s*1.176, dy+u, 1.16+v) for u, v in
               ((0, -.091), (.09, 0), (0, .091), (.118, .091), (.206, 0), (.118, -.091))],
              (-s*.018, 0, 0), MILK)


def skids():
    for s in (-1, 1):
        x = s*1.156
        path = [(x, -2.203, .325), (x, -2.07, .158), (x, -1.829, .082),
                (x, 1.47, .082), (x, 1.727, .153)]
        for a, b in zip(path, path[1:]):
            rod(a, b, .082, IRON, n=10)
        for point in path[1:-1]:
            ball(point, (.083, .083, .082), IRON, 8, 5)
        for y in (-1.18, .98):
            rod((x, y-.14, .093), (x, y+.14, .093), .093, RUBBER)
            rod((x*.48, y, .722), (x, y, .138), .084, INK)
            rod((x*.75, y, .411), (x*.97, y, .168), .093, EDGE)
            rod((x*.68, y, .498), (x*.75, y, .414), .103, GOLD)
            rod((x*.857, y, .305), (x*1.113, y*.523, .45), .042, IRON, n=7)
        box((x*1.11, -.05, .472), (.247, 1.472, .094), IRON, .028)
        box((x*1.21, -.05, .502), (.052, 1.465, .065), GOLD)
        for i in range(8):
            box((x*1.085, -.66+i*.17, .519), (.145, .076, .013), RUBBER)


def engines():
    for s in (-1, 1):
        x = s*.519
        tube([(-.98, 2.668, .254, .208), (-.786, 2.704, .368, .319),
              (.738, 2.703, .336, .294), (1.384, 2.626, .217, .215)], ORANGE, x, 16)
        rod((x, -.851, 2.687), (x, -1.019, 2.674), .238, IRON, .245, n=14)
        rod((x, -.997, 2.674), (x, -1.034, 2.674), .198, INK, n=14)
        for i in (-1, 0, 1):
            box((x, -1.039, 2.671+i*.084), (.326, .046, .028), EDGE)
        # Cooling louvres, raised spines and smoke-darkened exhaust collars.
        for i in range(5):
            box((s*.842, -.53+i*.205, 2.791), (.058, .103, .192), SHADE, rot=(.29, -s*.277, 0))
            box((s*.86, -.53+i*.205, 2.791), (.046, .065, .129), INK, rot=(.29, -s*.277, 0))
        box((x, -.061, 2.993), (.099, 1.345, .044), PEEL, .017)
        for y, r, tint in ((1.142, .221, IRON), (1.407, .214, INK), (1.448, .221, EDGE)):
            rod((x, y, 2.668), (x, y+(.287 if y < 1.4 else .044), 2.668), r, tint, n=14)
        rod((x, 1.48, 2.668), (x, 1.498, 2.668), .169, INK, n=14)
    rod((0, 0, 2.617), (0, 0, 3.094), .387, NAVY, .242, n=16)
    rod((0, 0, 3.063), (0, 0, 3.555), .124, EDGE, n=12)
    for z, r, tint in ((3.117, .263, IRON), (3.192, .2, GOLD), (3.402, .237, INK)):
        rod((0, 0, z-.042), (0, 0, z+.042), r, tint, n=14)


def tail():
    path = [(1.405, 1.9, .774, .608), (2.267, 2.05, .49, .413),
            (2.557, 2.117, .428, .37), (3.351, 2.238, .352, .308),
            (3.69, 2.284, .311, .281), (3.847, 2.311, .298, .266),
            (4.16, 2.348, .268, .252), (5.62, 2.543, .146, .161)]
    for i, tint in enumerate((ORANGE, PEEL, MILK, NAVY, MILK, NAVY, ORANGE)):
        tube(path[i:i+2], tint)
    # Tapered stabilisers with clipped tips and a swept vertical rudder.
    for s in (-1, 1):
        press([(s*x, y, 2.344+x*.103) for x, y in
               ((.1, 3.858), (1.25, 4.176), (1.32, 4.486), (.12, 4.503))], (0, 0, -.074), NAVY)
        press([(s*x, y, 2.355+x*.103) for x, y in
               ((.91, 4.078), (1.21, 4.16), (1.28, 4.486), (.97, 4.49))], (0, 0, -.084), MILK)
        ball((s*1.285, 4.297, 2.475), (.055, .128, .063), 'f36439' if s > 0 else '55c49c', 8, 5)
    press([(-.091, y, z) for y, z in ((4.988, 2.454), (5.387, 1.824), (5.646, 1.795),
          (5.735, 2.588), (5.951, 3.553), (5.578, 3.553))], (.182, 0, 0), ORANGE)
    for s in (-1, 1):
        press([(s*.102, y, z) for y, z in ((5.367, 3.146), (5.482, 3.362),
              (5.903, 3.362), (5.855, 3.146))], (-s*.018, 0, 0), MILK)
    box((0, 5.75, 3.555), (.21, .392, .062), INK, .017)
    ball((0, 5.741, 3.596), (.083, .111, .073), 'fa4627', 10, 6)
    rod((-.139, 5.48, 2.538), (.295, 5.48, 2.538), .11, IRON)
    with part('tailRotor', (.313, 5.48, 2.538)):
        for i in range(3):
            a = tau*i/3
            for r0, r1, tint in ((.06, .63, INK), (.63, .73, MILK), (.73, .855, PEEL)):
                press([(.292, 5.48+u*cos(a)-v*sin(a), 2.538+u*sin(a)+v*cos(a))
                       for u, v in ((r0, -.061), (r1, -.061), (r1, .089), (r0, .089))], (.044, 0, 0), tint)
        rod((.289, 5.48, 2.538), (.419, 5.48, 2.538), .127, MILK, .076)


def rotor():
    z = 3.529
    with part('mainRotor', (0, 0, z)):
        for i in range(4):
            a = tau*i/4

            def blade(u, v, h=0):
                return (u*cos(a)-v*sin(a), u*sin(a)+v*cos(a), z+h)

            rod(blade(.11, 0), blade(.74, 0), .077, EDGE, n=8)
            rod(blade(.14, .027, -.258), blade(.48, .027, -.031), .035, IRON, n=7)
            rod(blade(.354, 0), blade(.569, 0), .103, IRON, n=8)
            # Swept tip and alternating identification bands.
            strips = [(.605, -.075, .07), (.851, -.157, .105), (3.93, -.155, .105),
                      (4.128, -.163, .097), (4.253, -.17, .09), (4.51, -.261, .015), (4.561, -.24, -.04)]
            for (u, left, right), (v, l2, r2), tint in zip(strips, strips[1:], (IRON, INK, MILK, NAVY, PEEL, GOLD)):
                press([blade(u, left), blade(v, l2), blade(v, r2), blade(u, right)], (0, 0, -.049), tint)
        rod((0, 0, z-.076), (0, 0, z+.091), .257, NAVY, .224, n=16)
        ball((0, 0, z+.092), (.197, .197, .099), PEEL, 16, 6)


def parachute(cargo=False):
    # Each gore bulges between load-bearing seams and scallops at the free edge.
    gores = 8 if cargo else 12
    radius, rim, rise, drift = (1.012, 2.455, .759, .14) if cargo else (1.769, 3.906, 1.285, .447)
    palette = (GOLD, SEA, '53899a', MILK) if cargo else (ORANGE, PEEL, MILK, 'efdab1')
    rows = [(.108, .99), (.351, .95), (.673, .783), (.905, .519), (1, .19), (.996, .058), (.992, 0)]

    def point(i, w, row):
        u, v = rows[row]
        a = (i+w)*tau/gores
        bulge = sin(pi*w)*u
        r = radius*(u+.052*bulge)
        z = rim+rise*(v+.075*bulge)
        return Vector((r*cos(a), drift+r*sin(a), z))

    for i in range(gores):
        for j in range(len(rows)-1):
            tint = (palette[i % 4] if j < 4 else MILK if j == 4 else NAVY)
            pts = [point(i, k/4, row) for row in (j, j+1) for k in range(5)]
            append(pts, [(k, k+5, k+6, k+1) for k in range(4)], tint, True)
        # Double stitched radial tapes; the apex is vented, not a solid pole.
        for j in range(5):
            rod(point(i, 0, j), point(i, 0, j+1), .011 if cargo else .016, CANVAS, n=5, smooth=True)
        anchor = point(i, 0, -1)
        sx = 1 if cos((i+.5)*tau/gores) > 0 else -1
        sy = 1 if sin((i+.5)*tau/gores) > 0 else -1
        joint = (sx*.421, sy*.31, .858) if cargo else (sx*.476, sy*.091, 2.072)
        rod(joint, anchor, .015 if cargo else .018, CANVAS if cargo else 'ead9a7', n=5, smooth=True)
        rod(anchor, point(i, 0, 4), .029, NAVY, .021, n=6)
    ring((0, drift, rim+.99*rise), .108*radius, .029, INK, n=gores*2)
    if not cargo:
        for s in (-1, 1):
            for t in (-1, 1):
                rod((s*.31, .03, 1.17), (s*.476, t*.091, 2.072), .032, NAVY, n=6)
                rod((s*.45, t*.077, 1.94), (s*.476, t*.091, 2.072), .043, GOLD, n=6)
            ring((s*.31, .026, 1.18), .055, .02, EDGE, (pi/2, 0, 0), 10)


def cargo_case():
    # Ribbed marine case with brass toggles, wraparound webbing and recessed handle.
    box((0, 0, .371), (1.226, .866, .687), SEA, .069)
    box((0, 0, .636), (1.267, .909, .108), INK, .034)
    box((0, 0, .741), (1.282, .923, .174), '57858a', .052)
    for s in (-1, 1):
        box((s*.421, 0, .056), (.198, .902, .112), RUBBER, .023)
        box((s*.421, 0, .45), (.118, .938, .825), GOLD, .027)
        for t in (-1, 1):
            box((s*.421, t*.476, .557), (.166, .042, .167), INK, .014)
            box((s*.421, t*.504, .586), (.117, .025, .081), CANVAS)
            box((s*.421, t*.518, .54), (.071, .022, .051), GOLD)
            box((s*.574, t*.393, .182), (.119, .117, .218), IRON, .024)
            box((s*.421, t*.31, .854), (.133, .112, .052), IRON, .012)
            box((s*.617, t*.228, .35), (.061, .067, .418), NAVY)
        box((0, s*.439, .373), (.515, .036, .289), NAVY, .015)
        for i in (-1, 0, 1):
            box((i*.118, s*.464, .373), (.057, .019, .175), MILK, rot=(0, -.38, 0))
        rod((s*.645, -.21, .492), (s*.645, .21, .492), .038, EDGE, n=8)
    box((0, 0, .825), (.542, .327, .038), NAVY, .016)
    for s in (-1, 1):
        box((s*.164, 0, .867), (.068, .141, .106), IRON, .017)
    rod((-.164, 0, .915), (.164, 0, .915), .049, INK, n=8)
    with part('cargoCanopy', (0, 0, .858)):
        parachute(True)


def build():
    policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
    assert policy['sample'] and policy['reviewOnly'] and not policy['externalGeneration'] and not policy['batch']
    assert (ROOT/'art/bible'/policy['brief']).is_file() and (ROOT/'art/prompts/mission-flight.md').is_file()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    with part('transport') as aircraft:
        hull()
        doors()
        skids()
        engines()
        rotor()
        tail()
    with part('canopy', (0, 0, 1.17)) as chute:
        parachute()
    with part('crate') as case:
        cargo_case()
    bpy.context.view_layer.update()
    assert {o.name for o in bpy.context.scene.objects} == {
        'transport', 'hatch', 'mainRotor', 'tailRotor', 'canopy', 'crate', 'cargoCanopy'}
    for obj in bpy.context.scene.objects:
        obj.data.calc_loop_triangles()
        assert all(tri.area > 1e-9 for tri in obj.data.loop_triangles), obj.name
    report = {'id': 'flight-a-v001', 'status': 'review-only', 'date': '2026-12-23',
              'blender': bpy.app.version_string, 'source': '../../../tools/blender/mission_flight.py',
              'brief': '../../prompts/mission-flight.md', 'forward': '+Z', 'assets': {}}
    for root in (aircraft, chute, case):
        objects = [root] + list(root.children_recursive)
        pts = [o.matrix_world @ v.co for o in objects for v in o.data.vertices]
        size = [round(max(p[i] for p in pts)-min(p[i] for p in pts), 4) for i in (0, 2, 1)]
        floor = min(p.z for p in pts)
        assert abs(floor - (1.17 if root == chute else 0)) < .08
        report['assets'][root.name] = {'sizeXYZ': size, 'floor': round(floor, 4),
            'triangles': sum(len(p.vertices)-2 for o in objects for p in o.data.polygons),
            'nodes': sorted(o.name for o in objects)}
    OUT.mkdir(exist_ok=True)
    file = OUT/'flight.glb'
    result = bpy.ops.export_scene.gltf(filepath=str(file), export_format='GLB', export_yup=True,
        export_cameras=False, export_lights=False, export_animations=False, export_vertex_color='ACTIVE',
        export_texcoords=False, export_materials='EXPORT', export_attributes=False, export_normals=True)
    assert 'FINISHED' in result
    report['bytes'] = file.stat().st_size
    (OUT/'review.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
    print('FLIGHT-A', report)


if __name__ == '__main__':
    build()
