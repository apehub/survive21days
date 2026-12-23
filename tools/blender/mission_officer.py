"""Local review: blender -b --factory-startup --python-exit-code 1 -P tools/blender/mission_officer.py"""
import json
import struct
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mission_cast import ROOT, OUT, SIDES, INK, NAVY, IVORY, COPPER, STEEL, boot, strip, sweep
from yardkit import ball, box, loft, mesh, part, rod

COAT, FOLD, LAPEL, EDGE = '19515a', '12353f', '28707a', '53959b'
BRASS, GOLD, LEATHER = 'dc9947', 'ffcf70', '3d302b'
SKIN, LIGHT, BLUSH, SHADE = 'db9066', 'f4ad78', 'cb6e51', '914737'
HAIR, GREY, WHITE = '4b5358', '98a5a6', 'd5dbcf'
NECK, SHOULDER = (0, 0, 1.203), (-.307, 0, 1.117)
TIP = (-1.015, -.502, 1.496)


def cap():
    # A swept-up, forward-weighted crown. The rear sits much lower than the front.
    def edge(rx, ry, cy, height, rise):
        return [(rx*sin(a), cy-ry*cos(a), height+rise*cos(a)) for a in (tau*j/32 for j in range(32))]

    rows = [edge(.275, .256, .005, 1.701, .01), edge(.352, .323, -.018, 1.778, .047),
            edge(.356, .331, -.022, 1.806, .053), edge(.309, .294, -.019, 1.846, .037),
            edge(.182, .159, -.02, 1.883, .014), edge(.061, .055, -.024, 1.905, .002)]
    faces = [(j*32+i, j*32+(i+1) % 32, (j+1)*32+(i+1) % 32, (j+1)*32+i)
             for j in range(len(rows)-1) for i in range(32)]
    faces.extend([tuple(reversed(range(32))), tuple(range(160, 192))])
    mesh([v for row in rows for v in row], faces, COAT, True)
    sweep([(*p, .009) for p in rows[2]+rows[2][:1]], GOLD)
    loft([(1.617, .275, .258, 0, .003), (1.64, .288, .272, 0, .003),
          (1.724, .302, .282, 0, -.004)], INK, 32)
    loft([(1.692, .301, .286, 0, -.005), (1.711, .304, .291, 0, -.005)], LAPEL, 32)
    # Short bill, arced to keep the eyes visible from an elevated camera.
    rim, inner = [], []
    for j in range(-14, 15):
        t = j/14
        rim.append((.259*t, -.369+.253*t*t, 1.609+.016*t*t))
        inner.append((.259*t, -.218+.122*t*t, 1.654))
    for lift, paint in ((-.024, '0c171f'), (0, NAVY)):
        strip([[(x, y, z+lift) for x, y, z in row] for row in zip(inner, rim)], paint)
    strip([[(x, y, z), (x, y, z-.024)] for x, y, z in rim], INK)
    sweep([(x, y-.002, z-.005, .005) for x, y, z in rim], BRASS, 6)
    # Braided chin cord with a pair of plain fastening studs, not an insignia.
    for dz, paint in ((0, BRASS), (.014, GOLD)):
        sweep([(.299*sin(a), -.297*cos(a)-.006, 1.644+dz+.024*sin(a)**2, .01)
               for a in (j*.102 for j in range(-12, 13))], paint)
    for s, _ in SIDES:
        rod((s*.254, -.111, 1.669), (s*.294, -.121, 1.669), .033, COPPER, n=16)
        ball((s*.294, -.12, 1.669), (.011, .025, .025), GOLD)


def face():
    # The wide, square jaw separates this face from the fitter's large round beard.
    loft([(1.197, .099, .109, 0, -.084), (1.224, .169, .174, 0, -.061),
          (1.301, .227, .207, 0, -.038), (1.415, .253, .226, 0, -.022),
          (1.538, .259, .237, 0, -.014), (1.641, .239, .219, 0, -.009),
          (1.716, .17, .171, 0, -.003)], SKIN, 28)
    ball((0, .073, 1.482), (.263, .207, .226), HAIR, 22, 12)
    ball((0, -.215, 1.266), (.116, .051, .061), SKIN, 16, 8)
    sweep([(-.091, -.237, 1.284, .005), (-.032, -.268, 1.296, .01),
           (.028, -.268, 1.295, .01), (.092, -.237, 1.284, .004)], '6c3d32')
    for s, _ in SIDES:
        ball((s*.251, .002, 1.422), (.055, .05, .076), SKIN)
        ball((s*.275, -.033, 1.426), (.023, .021, .046), BLUSH)
        # Combed silver locks overlap the temples, tapering just above the ears.
        for i, paint in enumerate((HAIR, GREY, WHITE, GREY)):
            sweep([(s*(.209+.009*i), -.132, 1.622, .044),
                   (s*(.243+.007*i), -.087, 1.502+.026*i, .04),
                   (s*.269, -.024, 1.469+.035*i, .028),
                   (s*.216, .155, 1.43+.044*i, .008)], paint)
        sweep([(s*.231, -.111, 1.53, .026), (s*.235, -.091, 1.438, .032),
               (s*.226, -.067, 1.367, .009)], WHITE)
        ball((s*.156, -.187, 1.4), (.063, .028, .032), BLUSH)
        # A dark upper lid, warm sclera and a tiny off-centre highlight.
        ball((s*.096, -.229, 1.465), (.068, .027, .054), SHADE, 16, 8)
        ball((s*.096, -.241, 1.463), (.053, .024, .036), 'f5d8af', 16, 8)
        ball((s*.094-.006, -.26, 1.468), (.032, .015, .036), INK, 12, 8)
        ball((s*.094-.013, -.274, 1.48), (.009, .005, .01), IVORY, 8, 5)
        sweep([(s*.035, -.251, 1.482, .005), (s*.096, -.267, 1.499, .01),
               (s*.157, -.22, 1.494, .005)], LEATHER)
        sweep([(s*.024, -.263, 1.503, .012), (s*.079, -.262, 1.521, .025),
               (s*.139, -.229, 1.544, .024), (s*.197, -.174, 1.537, .004)], HAIR)
        sweep([(s*.071, -.272, 1.534, .009), (s*.131, -.249, 1.552, .012),
               (s*.188, -.188, 1.541, .002)], GREY)
        for j in range(2):
            sweep([(s*.127, -.231, 1.424-.013*j, .004), (s*.17, -.208, 1.437-.012*j, .005),
                   (s*.194, -.174, 1.447-.008*j, .001)], SHADE, 6)
        for j, paint in enumerate((HAIR, GREY, WHITE)):
            sweep([(s*.002, -.277, 1.338+.009*j, .015), (s*.053, -.271, 1.321+.013*j, .024),
                   (s*.113, -.229, 1.298+.013*j, .017), (s*.151, -.192, 1.273+.01*j, .004)], paint)
    loft([(1.35, .044, .039, 0, -.254), (1.39, .066, .056, 0, -.273),
          (1.424, .046, .043, 0, -.268), (1.5, .025, .024, 0, -.244)], LIGHT, 14)
    for s, _ in SIDES:
        ball((s*.047, -.273, 1.378), (.025, .028, .023), SKIN)
        ball((s*.036, -.302, 1.369), (.011, .006, .006), SHADE, 8, 5)


def tunic():
    loft([(.572, .278, .198, 0, .006), (.625, .279, .202, 0, 0),
          (.794, .236, .185, 0, 0), (.975, .267, .204, 0, 0),
          (1.121, .322, .186, 0, 0), (1.182, .297, .157, 0, 0),
          (1.219, .169, .132, 0, 0)], COAT, 28)
    rod((0, 0, 1.156), (0, 0, 1.294), .127, SKIN, n=20, smooth=True)
    loft([(1.16, .157, .152, 0, .003), (1.229, .158, .146, 0, .011)], IVORY, 20)
    strip([[(-x, y, z), (x, y, z)] for x, y, z in ((.129, -.169, 1.197),
           (.094, -.202, 1.107), (.027, -.214, .987))], IVORY)
    box((0, -.212, 1.134), (.061, .034, .061), INK, .009, (0, .78, 0))
    strip([[(-x, y, z), (x, y, z)] for x, y, z in ((.018, -.225, 1.12),
           (.039, -.228, 1.016), (.005, -.217, .968))], NAVY)
    # Both lapels turn out sharply at the notch, leaving the shirt and tie exposed.
    for s, _ in SIDES:
        inner = [(s*.131, -.158, 1.209), (s*.106, -.191, 1.151),
                 (s*.073, -.219, 1.068), (s*.001, -.226, .937)]
        outer = [(s*.169, -.121, 1.192), (s*.226, -.145, 1.122),
                 (s*.143, -.188, 1.114), (s*.046, -.213, .955)]
        strip(list(zip(inner, outer)), LAPEL)
        mesh([outer[2], (s*.2, -.183, 1.081), outer[3]], [(0, 1, 2)], FOLD)
        sweep([(*p, .005) for p in inner], EDGE, 6)
        box((s*.24, -.003, 1.219), (.214, .114, .038), FOLD, .013, (0, s*.103, 0))
        box((s*.243, -.005, 1.237), (.193, .1, .019), BRASS, .008, (0, s*.103, 0))
        box((s*.24, -.004, 1.247), (.16, .066, .01), LAPEL, .004, (0, s*.103, 0))
        for i in range(3):
            z = .816+.069*i
            ball((s*.07, -.188-.01*i, z), (.019, .013, .019), BRASS)
            ball((s*.07, -.198-.01*i, z+.006), (.011, .004, .008), GOLD, 8, 5)
        box((s*.17, -.154, .661), (.129, .039, .044), FOLD, .01, (0, 0, s*.37))
        sweep([(s*.139, .13, 1.15, .005), (s*.098, .187, .94, .006),
               (s*.085, .177, .76, .005), (s*.146, .18, .588, .005)], FOLD, 6)
    # A small seam and a plain belt clasp; no insignia or real-world decorations.
    box((.189, -.155, 1.015), (.123, .026, .028), FOLD, .006, (0, 0, .46))
    box((.204, -.16, 1.032), (.078, .02, .016), IVORY, .005, (0, 0, .46))
    loft([(.705, .263, .204, 0, 0), (.783, .249, .196, 0, 0)], LEATHER, 24)
    box((0, -.206, .744), (.137, .033, .078), BRASS, .01)
    box((0, -.226, .744), (.103, .013, .05), LEATHER, .005)
    rod((-.023, -.236, .744), (.067, -.236, .744), .007, GOLD)


def sleeve(start, elbow, wrist):
    ball(start, (.129, .135, .118), COAT, 16, 10)
    a, b, c = map(Vector, (start, elbow, wrist))
    sweep([(*a, .118), (*a.lerp(b, .46), .114), (*a.lerp(b, .87), .098),
           (*b, .096), (*b.lerp(c, .24), .103), (*b.lerp(c, .72), .084), (*c, .08)], COAT, 16)
    ball(elbow, (.097, .096, .096), FOLD)
    for t1, t2, radius, paint in ((.663, .958, .09, FOLD), (.701, .743, .094, GOLD),
                                  (.782, .845, .093, BRASS), (.944, 1.043, .074, IVORY)):
        rod(b.lerp(c, t1), b.lerp(c, t2), radius, paint, n=16, smooth=True)


def gesture():
    wrist = (-.766, -.332, 1.333)
    sleeve(SHOULDER, (-.58, -.127, 1.139), wrist)
    ball((-.813, -.365, 1.357), (.096, .079, .08), SKIN, 14, 8)
    # Three curled fingers below the extended index; a thumb crosses the palm.
    for j in range(3):
        x, y, z = -.82-.018*j, -.337-.032*j, 1.326+.022*j
        sweep([(x, y, z, .029), (x-.047, y-.028, z-.017, .024),
               (x-.043, y-.064, z-.041, .018), (x-.012, y-.077, z-.03, .012)], LIGHT, 9)
    sweep([(-.79, -.404, 1.383, .034), (-.811, -.448, 1.35, .025),
           (-.856, -.446, 1.341, .016)], SKIN, 10)
    sweep([(-.834, -.389, 1.392, .035), (-.903, -.438, 1.435, .027),
           (-.965, -.471, 1.469, .023), (*TIP, .018)], LIGHT, 10)
    ball(TIP, (.018, .018, .018), LIGHT, 10, 6)


def clipboard():
    sleeve((.307, 0, 1.117), (.392, .012, .845), (.336, -.242, .741))
    box((.247, -.267, .771), (.29, .034, .39), LEATHER, .014)
    box((.247, -.289, .771), (.259, .015, .357), 'c6b894', .004)
    box((.245, -.299, .781), (.249, .009, .342), 'f4e4bb', .003)
    box((.247, -.301, .951), (.114, .045, .049), STEEL, .009)
    rod((.193, -.324, .949), (.301, -.324, .949), .009, WHITE)
    for i, length in enumerate((.122, .164, .145, .087)):
        box((.144+length/2, -.305, .875-.028*i), (length, .004, .009), '928a76')
    ball((.374, -.279, .725), (.067, .06, .078), SKIN)
    for j in range(4):
        z = .682+j*.031
        sweep([(.397, -.3, z, .023), (.373, -.331, z+.007, .019),
               (.314+.007*abs(2-j), -.326, z+.012, .014)], LIGHT, 8)
    ball((.325, -.239, .784), (.038, .027, .056), SKIN)


def officer():
    with part('officer') as root:
        ball((0, 0, .654), (.229, .165, .111), NAVY, 16)
        for s, side in SIDES:
            with part('hip'+side, (s*.126, 0, .647)):
                boot(s)
                sweep([(s*.229, .01, .299, .007), (s*.217, -.034, .419, .008),
                       (s*.238, 0, .559, .009), (s*.241, 0, .635, .008)], BRASS, 6)
        with part('spine', (0, .005, .704)):
            tunic()
            with part('head', NECK):
                face()
                cap()
            with part('armR', SHOULDER):
                gesture()
            with part('armL', (.307, 0, 1.117)):
                clipboard()
    return root


def xyz(point):
    return [round(point[0], 4), round(point[2], 4), round(-point[1], 4)]


def main():
    policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
    assert policy['sample'] and policy['reviewOnly'] and not policy['externalGeneration'] and not policy['batch']
    assert '`officer`' in (ROOT/'art/prompts/mission-cast.md').read_text(encoding='utf-8')
    assert (ROOT/'art/bible'/policy['brief']).is_file() and OUT.is_dir()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    root = officer()
    bpy.context.view_layer.update()
    objects = [root, *root.children_recursive]
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    points = [obj.matrix_world @ v.co for obj in objects for v in obj.data.vertices]
    floor = min(v.z for v in points)
    size = [round(max(v[i] for v in points)-min(v[i] for v in points), 4) for i in (0, 2, 1)]
    assert abs(floor) < .005 and 1.88 < size[1] < 1.93
    assert min(v.x for v in points) < TIP[0] and min(v.y for v in points) < TIP[1]
    file = OUT/'officer.glb'
    result = bpy.ops.export_scene.gltf(filepath=str(file), export_format='GLB', use_selection=True,
        export_yup=True, export_animations=False, export_cameras=False, export_lights=False,
        export_vertex_color='ACTIVE', export_attributes=False, export_materials='EXPORT',
        export_texcoords=False, export_normals=True)
    assert 'FINISHED' in result
    raw = file.read_bytes()
    magic, version, length, n, kind = struct.unpack_from('<4sIII4s', raw)
    assert (magic, version, length, kind) == (b'glTF', 2, len(raw), b'JSON')
    asset = json.loads(raw[20:20+n])
    assert 'images' not in asset and all('uri' not in b for b in asset['buffers'])
    assert len(asset['materials']) == 1 and asset['materials'][0]['name'] == 'Yard_canvas'
    nodes = sorted(node['name'] for node in asset['nodes'])
    assert nodes == ['armL', 'armR', 'head', 'hipL', 'hipR', 'officer', 'spine']
    assert len(asset['meshes']) == len(nodes)
    triangles = 0
    for item in asset['meshes']:
        primitive, = item['primitives']
        assert primitive['material'] == 0 and {'POSITION', 'NORMAL', 'COLOR_0'} <= primitive['attributes'].keys()
        triangles += asset['accessors'][primitive['indices']]['count']//3
    measurements = dict(sizeXYZ=size, floor=round(floor, 4), triangles=triangles, nodes=nodes, bytes=len(raw))
    record = dict(id='mission-officer-v001', status='review-only', date='2026-12-23',
                  blender=bpy.app.version_string, brief='../../prompts/mission-cast.md',
                  source='../../../tools/blender/mission_officer.py', forward='+Z', up='+Y',
                  material='Yard_canvas', assets={'officer': measurements},
                  neutralPose=dict(origin='feet', head=xyz(NECK), armR=xyz(SHOULDER),
                                   rightIndexTip=xyz(TIP), leftHand='clipboard', rotations='identity'))
    (OUT/'officer.json').write_text(json.dumps(record, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    print('OFFICER', measurements)


if __name__ == '__main__':
    main()
