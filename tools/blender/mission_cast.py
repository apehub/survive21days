"""Local review only: blender -b --factory-startup --python-exit-code 1 -P tools/blender/mission_cast.py"""
import json
import struct
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from yardkit import ball, box, loft, mesh, part, ring, rod
from fitter import boot

ROOT = HERE.parents[1]
OUT = ROOT / 'art/review/cast'
SIDES = ((-1, 'R'), (1, 'L'))
INK, NAVY, BLUE, EDGE = '14212b', '253843', '315b69', '64969c'
FIRE, SUN, RUST, IVORY = 'ee5526', 'ff853d', '9b311e', 'fff0bd'
COPPER, STEEL, SILVER, RUBBER = 'db9245', '55747c', 'a5bab1', '20262c'


def sweep(knots, paint, n=8):
    """Continuous tapered folds, piping and fingers. Each knot carries its radius."""
    path = [Vector(p[:3]) for p in knots]
    verts, faces = [], []
    axis = (path[1] - path[0]).orthogonal().normalized()
    for j, p in enumerate(path):
        tangent = (path[min(j+1, len(path)-1)] - path[max(0, j-1)]).normalized()
        side = tangent.cross(axis).normalized()
        axis = side.cross(tangent)
        for k in range(n):
            a = k * tau / n
            verts.append(p + (axis * cos(a) + side * sin(a)) * knots[j][3])
            if j:
                u, v = (j-1)*n+k, (j-1)*n+(k+1) % n
                faces.append((u, v, v+n, u+n))
    faces.extend((tuple(reversed(range(n))), tuple(range(len(verts)-n, len(verts)))))
    mesh(verts, faces, paint, True)


def strip(rows, paint):
    mesh([v for row in rows for v in row],
         [(i, i+1, i+3, i+2) for i in range(0, 2*len(rows)-2, 2)], paint, True)


def helmet():
    # A continuous deep shell with two raised rails and a curved ivory crown stripe.
    ball((0, .001, 1.46), (.269, .254, .284), NAVY, 20, 12)
    shell = [(1.49, .305, .292, 0, .02), (1.63, .346, .321, 0, .008),
             (1.72, .322, .31, 0, .014), (1.811, .257, .268, 0, .023),
             (1.869, .173, .176, 0, .023), (1.892, .062, .073, 0, .02)]
    loft(shell, FIRE, 28)
    loft([(1.579, .344, .34, 0, -.018), (1.619, .356, .37, 0, -.022)], RUBBER, 28)
    loft([(1.61, .361, .379, 0, -.022), (1.646, .363, .381, 0, -.022),
          (1.674, .346, .335, 0, -.005)], SUN, 28)
    spine = [(z, rx, ry, cy, s) for s in (-1, 1)
             for z, rx, ry, _, cy in (shell[1:] if s < 0 else reversed(shell[1:]))]
    strip([[(d*.053, cy+s*ry*.975, z+.008) for d in (-1, 1)]
           for z, _, ry, cy, s in spine], IVORY)
    for s in (-1, 1):
        sweep([(s*rx*.47, cy+d*ry*.89, z, .017) for z, rx, ry, cy, d in spine], RUST)
        sweep([(s*(rx*.47+.01), cy+d*ry*.89, z+.008, .014) for z, rx, ry, cy, d in spine], SUN)
        for j in range(3):
            y = .004 + .051*j
            box((s*(.316-.004*j*j), y, 1.738), (.022, .024, .064), RUST, .005,
                (-.33, s*.53, s*.15*j))
        # Ear cups sit below the flared rain lip, with a second shell and brass rivets.
        for x, radius, c in ((.274, .141, INK), (.312, .117, BLUE), (.324, .094, STEEL), (.331, .079, NAVY)):
            rod((s*(x-.045), -.004, 1.464), (s*x, -.004, 1.464), radius, c, n=16)
        for y in (-.048, .048):
            rod((s*.33, y, 1.45), (s*.341, y, 1.45), .014, COPPER, n=7)
        box((s*.318, .009, 1.571), (.055, .052, .129), RUBBER, .013)
        box((s*.345, .009, 1.575), (.013, .036, .067), IVORY, .004)
    # Curved, vertically graded one-piece visor. The centre dips to a nose bridge.
    def lens(angle, z, lift):
        return ((.306+lift)*sin(angle), -(.315+lift)*cos(angle)-.038,
                z + .059*sin(angle)**2)
    for bottom, top, lift, col in ((1.356, 1.603, 0, INK), (1.38, 1.58, .008, STEEL),
                                  (1.397, 1.563, .013, '112937'), (1.455, 1.561, .016, '176579'),
                                  (1.516, 1.555, .019, '43b4bd')):
        strip([[lens(i*.09, z, lift) for z in (bottom, top)] for i in range(-15, 16)], col)
    for a, width, height in ((-.83, .25, .092), (-.506, .058, .084), (.56, .203, .056)):
        strip([[lens(a+u, 1.549, .023), lens(a+u-.188, 1.549-height, .023)]
               for u in (0, width*.5, width)], 'a4ece0')
    # Folded lower mask and a pair of inclined, ribbed filters.
    loft([(1.218, .132, .111, 0, -.071), (1.291, .215, .214, 0, -.089),
          (1.402, .209, .214, 0, -.074)], INK, 14)
    loft([(1.231, .072, .069, 0, -.243), (1.292, .114, .075, 0, -.284),
          (1.382, .079, .072, 0, -.283), (1.438, .028, .044, 0, -.268)], STEEL, 8, False)
    for j in range(3):
        box((0, -.354, 1.287+.029*j), (.114-.018*j, .013, .015), INK)
    for s in (-1, 1):
        def p(d):
            return (s*(.146+.674*d), -.184-.738*d, 1.315-.129*d)
        for a, b, r, c in ((0, .075, .089, RUBBER), (.073, .111, .082, COPPER),
                           (.108, .132, .078, IVORY), (.131, .141, .062, INK), (.14, .148, .031, BLUE)):
            rod(p(a), p(b), r, c, n=12)
        sweep([(s*.276, .05, 1.366, .025), (s*.255, .124, 1.305, .025),
               (s*.174, .117, 1.225, .025)], RUBBER)
    box((0, -.337, 1.661), (.153, .106, .105), NAVY, .021)
    box((0, -.394, 1.666), (.119, .015, .065), COPPER, .006)
    box((0, -.405, 1.667), (.099, .012, .041), IVORY)


def rescue_pack():
    box((0, .269, .985), (.494, .28, .565), NAVY, .057)
    box((0, .357, 1.051), (.437, .189, .379), BLUE, .049)
    for s in (-1, 1):
        box((s*.151, .429, 1.057), (.046, .062, .347), RUBBER, .009)
        box((s*.151, .469, 1.119), (.068, .029, .064), COPPER, .006)
        box((s*.151, .485, 1.115), (.042, .01, .026), RUBBER)
        rod((s*.237, .262, .82), (s*.237, .262, 1.181), .026, STEEL)
    # Rolled thermal blanket, cinch straps and transmitter whip.
    rod((-.309, .334, 1.236), (.309, .334, 1.236), .102, FIRE, n=18, smooth=True)
    for s in (-1, 1):
        ring((s*.308, .334, 1.236), .073, .013, RUST, (0, pi/2, 0), 12)
        ring((s*.31, .334, 1.236), .04, .011, SUN, (0, pi/2, 0), 12)
        rod((s*.153, .334, 1.236), (s*.21, .334, 1.236), .108, RUBBER, n=16)
    box((.249, .286, .96), (.114, .159, .337), RUBBER, .018)
    box((.262, .368, .98), (.069, .015, .093), EDGE, .007)
    rod((.276, .249, 1.085), (.333, .256, 1.386), .026, INK, .019)
    rod((.331, .256, 1.36), (.408, .276, 1.754), .012, INK, .007)
    rod((.405, .275, 1.741), (.41, .276, 1.77), .013, SUN)
    with part('satchel', (0, .457, .899)):
        box((0, .457, .899), (.374, .164, .253), '25645a', .039)
        box((0, .516, .954), (.361, .068, .128), '499d87', .023)
        box((0, .553, .909), (.147, .022, .034), IVORY, .007)
        for s in (-1, 1):
            box((s*.124, .547, .914), (.039, .032, .121), NAVY, .008)
            box((s*.124, .569, .893), (.036, .019, .035), COPPER, .005)


def harness():
    loft([(.648, .202, .156, 0, 0), (.776, .24, .18, 0, 0), (.951, .261, .187, 0, 0),
          (1.111, .301, .183, 0, 0), (1.18, .229, .132, 0, 0)], BLUE)
    loft([(.694, .253, .204, 0, 0), (.782, .259, .207, 0, 0)], RUBBER)
    box((0, -.204, .741), (.129, .031, .066), COPPER, .008)
    box((0, -.223, .741), (.079, .015, .031), INK)
    box((0, -.169, .989), (.416, .112, .326), NAVY, .042)
    for s in (-1, 1):
        sweep([(s*.151, -.193, .826, .039), (s*.178, -.192, 1.095, .049),
               (s*.199, -.102, 1.155, .046), (s*.193, .09, 1.149, .046),
               (s*.181, .188, 1.012, .042)], RUBBER)
        box((s*.182, -.223, 1.087), (.084, .039, .064), COPPER, .009)
        box((s*.182, -.245, 1.087), (.047, .01, .029), INK)
        box((s*.234, -.079, .728), (.131, .194, .182), NAVY, .023)
        box((s*.291, -.079, .769), (.035, .183, .069), STEEL, .014)
        box((s*.308, -.09, .753), (.016, .063, .027), IVORY)
    for j in range(-1, 2):
        box((j*.112, -.223, .888), (.099, .073, .151), BLUE, .013)
        box((j*.112, -.254, .931), (.098, .036, .063), STEEL, .007)
        box((j*.112, -.271, .904), (.037, .014, .045), INK)
    for z, w in ((1.044, .19), (1.083, .14)):
        box((0, -.229, z), (w, .015, .018), EDGE)
    for z, r, c in ((1.148, .224, RUST), (1.189, .244, FIRE), (1.221, .219, SUN)):
        ball((0, .004, z), (r, .231, .062), c, 16, 7)
    with part('pack', (0, .16, .986)):
        rescue_pack()


def carbine():
    x, h = -.15, 1.11
    # Broad butt pad, angled magazine, ventilated fore-end, hooded sight and brake.
    box((x, -.211, 1.086), (.105, .193, .131), INK, .016)
    box((x, -.391, h), (.127, .357, .152), STEEL, .014)
    box((x, -.547, 1.177), (.096, .594, .035), RUBBER, .006)
    box((x, -.356, .982), (.088, .091, .191), RUBBER, .009, (.29, 0, 0))
    box((x, -.506, .936), (.104, .115, .238), INK, .013, (-.216, 0, 0))
    box((x, -.526, .859), (.111, .122, .037), COPPER, .005, (-.216, 0, 0))
    box((x, -.701, h), (.145, .346, .132), INK, .019)
    for s in (-1, 1):
        box((x+s*.064, -.413, 1.124), (.015, .179, .049), NAVY)
        for i in range(5):
            box((x+s*.074, -.581-i*.055, h+.012), (.017, .032, .079), STEEL, .005)
    box((x, -.487, 1.216), (.071, .091, .059), INK, .006)
    for a, b, r, c in ((.376, .566, .058, RUBBER), (.533, .572, .061, COPPER),
                       (.57, .577, .044, '1c525f'), (.576, .58, .029, '77ddd6')):
        rod((x, -a, 1.253), (x, -b, 1.253), r, c, n=12)
    for a, b, r, c in ((.823, 1.147, .043, STEEL), (.848, .918, .068, RUST),
                       (.877, .915, .069, SUN), (1.039, 1.174, .061, INK),
                       (1.118, 1.139, .063, SILVER), (1.173, 1.18, .039, '090f15')):
        rod((x, -a, h), (x, -b, h), r, c, n=12)
    box((x, -.853, 1.201), (.034, .035, .094), INK, .004)
    box((x, -.854, 1.243), (.036, .038, .014), IVORY)


def gauntlet(s):
    x = s*.31
    elbow = (-.376, -.186, .892) if s < 0 else (.302, -.326, .901)
    grip = (-.176, -.362, .991) if s < 0 else (-.089, -.654, 1.019)
    rod((x, -.005, 1.08), elbow, .122, BLUE, .092, 12, True)
    ball(elbow, (.107, .107, .099), NAVY)
    ball((x, -.01, 1.069), (.141, .162, .147), NAVY, 16, 9)
    loft([(1.013, .144, .174, x, -.012), (1.078, .151, .18, x, -.012),
          (1.158, .123, .136, x, -.011), (1.207, .064, .068, x, 0)], FIRE, 16)
    loft([(1.043, .154, .183, x, -.012), (1.083, .155, .185, x, -.012)], IVORY, 16)
    ring((x, .039, 1.174), .046, .009, COPPER, (pi/3, 0, 0), 12)
    wrist = Vector(elbow).lerp(Vector(grip), .81)
    rod(elbow, wrist, .095, STEEL, .075, 12, True)
    rod(Vector(elbow).lerp(wrist, .53), wrist, .096, RUBBER, .086, 12)
    rod(Vector(elbow).lerp(wrist, .57), Vector(elbow).lerp(wrist, .72), .096, COPPER, .093, 12)
    ball(grip, (.091, .091, .082), NAVY)
    for i in range(4):
        if s < 0:
            ball((-.197, -.413, .952+.032*i), (.048, .031, .022), STEEL, 8, 5)
        else:
            ball((-.16, -.709+.039*i, 1.009), (.062, .024, .033), STEEL, 8, 5)
    if s < 0:
        with part('rifle', grip):
            carbine()


def hero():
    ball((0, 0, .654), (.232, .171, .114), NAVY, 16)
    for s, side in SIDES:
        with part('hip'+side, (s*.126, 0, .647)):
            boot(s)
            box((s*.218, .004, .561), (.089, .182, .163), NAVY, .021)
            box((s*.258, .004, .609), (.037, .185, .071), BLUE, .012)
            box((s*.271, .004, .583), (.021, .071, .035), SUN, .006)
    with part('spine', (0, .005, .704)):
        harness()
        with part('head', (0, 0, 1.199)):
            helmet()
        for s, side in SIDES:
            with part('arm'+side, (s*.31, 0, 1.091)):
                gauntlet(s)


# Drifter: no mirrored costume halves. Its free hand leads the eye along the attack.
SKIN, PALE, MOSS, SHADOW = '92b399', 'bad2a4', '607e71', '395351'
COAT, HEM, LINING, WET = '794555', 'b36a65', '592e41', '403446'
HAIR, LIP = '233339', '6d4148'


def drifter_face():
    loft([(1.128, .113, .128, .017, -.429), (1.207, .164, .16, .018, -.408),
          (1.34, .229, .211, 0, -.369), (1.494, .236, .218, -.014, -.337),
          (1.605, .168, .167, -.023, -.317), (1.639, .078, .092, -.016, -.32)], SKIN, 16)
    for s in (-1, 1):
        ball((s*.227, -.347, 1.346), (.049, .042, .068), MOSS, 8, 5)
        ball((s*.124, -.531, 1.308), (.072, .043, .051), PALE, 10, 6)
        x, z = s*.097, 1.409-.013*s
        ball((x, -.544, z), (.095, .051, .084), SHADOW, 12, 6)
        ball((x, -.565, z), (.078, .043, .064), '312535', 10, 6)
        ball((x, -.598, z-.009), (.039 if s < 0 else .029, .019, .029), 'ff9b51', 10, 6)
        ball((x, -.615, z-.004), (.015, .008, .02), 'ffe097', 7, 4)
        sweep([(s*.009, -.579, z+.033, .018), (s*.092, -.584, z+.069, .038),
               (s*.187, -.489, z+.079, .012)], MOSS, 7)
        sweep([(s*.084, -.579, z-.049, .014), (s*.137, -.565, z-.059, .009),
               (s*.18, -.534, z-.023, .002)], '59635f', 5)
    ball((.004, -.585, 1.328), (.049, .042, .047), MOSS, 9, 6)
    for s in (-1, 1):
        ball((s*.021, -.619, 1.321), (.009, .008, .012), SHADOW, 6, 4)
    ball((.013, -.547, 1.222), (.128, .038, .084), LIP, 12, 6)
    ball((.017, -.569, 1.222), (.112, .03, .068), '311f2a', 12, 6)
    for x, z, h in ((-.059, 1.249, .043), (-.029, 1.264, .033), (.005, 1.26, .046),
                    (.069, 1.247, .039), (.052, 1.181, .026), (.018, 1.174, .024)):
        box((x, -.594, z), (.026, .019, h), 'dfd29c', rot=(0, x*3, 0))
    ball((-.023, -.263, 1.516), (.239, .217, .173), HAIR, 14, 8)
    # Wet broken curls swept across the forehead, with a bald crescent at the crown.
    for i, (x, y, z) in enumerate(((-.218, -.42, 1.38), (-.182, -.5, 1.463),
            (-.132, -.537, 1.539), (-.074, -.563, 1.518), (.054, -.5, 1.593),
            (.161, -.486, 1.445), (.219, -.401, 1.377))):
        sweep([(x*.62, -.302, 1.642, .051), (x*.87, y+.067, z+.112, .059),
               (x, y, z, .006)], (HAIR, '314247', '354d4b')[i % 3], 6)
    for j, x in enumerate((-.179, -.108, -.053, .04, .128, .176)):
        sweep([(x*.78, -.191, 1.62, .052), (x, -.112, 1.513, .061),
               (x+.022, -.043, 1.367+.041*(j % 3), .007)], (HAIR, '364745')[j % 2], 6)
    for x, y, z, r in ((-.045, -.393, 1.671, .085), (.034, -.379, 1.666, .05), (.101, -.274, 1.658, .045)):
        ball((x, y, z), (r, r*1.04, r*.43), MOSS, 8, 5)


def torn_coat():
    # Project the chest forward while leaving a high ridge of bunched cloth at the back.
    loft([(.632, .164, .113, 0, -.007), (.89, .187, .146, -.022, -.061),
          (1.116, .223, .166, 0, -.164), (1.238, .124, .131, 0, -.223)], 'ac927c', 12)
    n = 24
    rows = []
    for z, rx, ry, y in ((.56, .247, .194, .012), (.76, .211, .175, -.01),
                         (.977, .211, .196, -.03), (1.153, .286, .221, -.112),
                         (1.256, .245, .209, -.139), (1.326, .115, .144, -.17)):
        line = []
        for i in range(n+1):
            a = -1.292 + 5.716*i/n
            height = z + .033*cos(a*3+.78)
            if not rows:
                height += (.052, -.08, .021, -.033, .086, -.016, .037, -.108)[i % 8]
            line.append((rx*cos(a), y+ry*sin(a), height))
        rows.append(line)
    for j, c in enumerate((LINING, COAT, COAT, '8c4f5a', COAT)):
        strip(list(zip(rows[j], rows[j+1])), c)
    for i in (0, n):
        sweep([(*row[i], .018) for row in rows], HEM, 6)
    for s in (-1, 1):
        sweep([(s*.222, -.181, 1.22, .04), (s*.166, -.296, 1.167, .047),
               (s*.077, -.31, 1.02, .007)], HEM, 6)
    for i in (3, 5, 9, 14, 16, 20, 22):
        start = Vector(rows[2][i])
        end = Vector(rows[0][i])
        mid = Vector(rows[1][i])
        push = Vector((mid.x, mid.y, 0)).normalized()
        sweep([(start.x, start.y, start.z, .008), (*(mid+push*.006), .019),
               (*(end+push*.005), .003)], LINING if i % 2 else HEM, 5)
    # Stitching by the rear vent and a ripped flap hanging off the shoulder.
    for j in range(4):
        rod((-.066+.025*j, .122-.011*j, 1.132+.026*j),
            (.013+.025*j, .116-.013*j, 1.111+.026*j), .008, 'd19c79', n=5)
    strip([[(.116, .055, 1.201), (.221, .033, 1.148)], [(.156, .143, 1.121), (.253, .077, 1.086)],
           [(.21, .196, .984), (.263, .098, 1.064)]], LINING)
    sweep([(.045, -.297, 1.088, .026), (.088, -.24, .936, .041), (.124, -.224, .824, .004)], WET, 6)


def reach(s):
    high = s < 0
    shoulder = (s*.241, -.152, 1.155)
    elbow = (-.376, -.428, 1.133) if high else (.388, -.369, .889)
    wrist = (-.372, -.83, 1.299) if high else (.46, -.628, .793)
    ball(shoulder, (.128, .148, .144), COAT, 10, 6)
    cuff = Vector(shoulder).lerp(Vector(elbow), .55 if high else 1.07)
    rod(shoulder, cuff, .115, COAT, .093, 10, True)
    rod(Vector(shoulder).lerp(cuff, .8), cuff, .111, LINING, .104, 9)
    sweep([(*cuff, .069), (*elbow, .074), (*Vector(elbow).lerp(Vector(wrist), .31), .078),
           (*wrist, .049)], SKIN, 9)
    for j in range(3):
        x, y, z = cuff
        dx = s*.054*(j-1)
        sweep([(x+dx, y, z-.071, .042), (x+dx+s*.017, y-.066, z-.119, .031),
               (x+dx+s*.044, y-.086, z-.159-.042*(j % 2), .003)], (COAT, LINING, HEM)[j], 5)
    if not high:
        for j in range(3):
            t = .42+.115*j
            rod(Vector(elbow).lerp(Vector(wrist), t), Vector(elbow).lerp(Vector(wrist), t+.14),
                .079-.005*j, ('92846f', 'd8ba8c', 'bd9a7d')[j], n=9)
    x, y, z = wrist
    ball((x, y-.051, z+.008), (.096, .095, .057), SKIN, 9, 5)
    for i, length in enumerate((.104, .149, .157, .132)):
        d = (i-1.5)*.043
        bend = .047 if high else -.029
        tip = (x+1.68*d, y-.117-length, z+bend-.068)
        sweep([(x+d, y-.076, z+.013, .027), (x+1.42*d, y-.103-length*.61, z+bend, .021),
               (*tip, .014), (tip[0], tip[1]+.016, tip[2]-.034, .005)], PALE, 6)
        rod((tip[0], tip[1]-.005, tip[2]+.013), (tip[0], tip[1]+.012, tip[2]-.043), .014, SHADOW, .003, 5)
    sweep([(x-s*.056, y-.034, z, .035), (x-s*.144, y-.087, z-.023, .026),
           (x-s*.146, y-.133, z-.064, .009)], MOSS, 6)


def shuffle(s):
    x, y = s*.119, s*.085
    loft([(.174, .071, .076, x, y), (.311, .081, .091, x*1.08, y-.051),
          (.427, .092, .093, x*.93, y-.105), (.539, .095, .098, x, y-.043),
          (.706, .101, .117, x, .002)], WET, 10)
    ball((x*.93, y-.168, .425), (.065, .047, .061), MOSS if s < 0 else '584450', 8, 5)
    for j in (-1, 1):
        rod((x-.044, y-.201, .42+.044*j), (x+.044, y-.206, .405+.038*j), .012, '735765', .008, 6)
    loft([(.002, .091, .143, x, y-.042), (.046, .097, .153, x, y-.042)], RUBBER, 10, False)
    loft([(.036, .096, .153, x, y-.042), (.078, .091, .144, x, y-.049),
          (.134, .089, .109, x, y), (.207, .086, .091, x, y)], '654843', 10)
    for j in range(2):
        rod((x-.052, y-.112+.019*j, .117+.031*j), (x+.057, y-.121+.019*j, .108+.042*j), .009, 'bc946a', n=5)


def infected():
    ball((0, 0, .647), (.186, .134, .099), WET, 10, 5)
    for s, side in SIDES:
        with part('hip'+side, (s*.119, 0, .647)):
            shuffle(s)
    with part('spine', (0, .005, .704)):
        torn_coat()
        with part('head', (0, -.209, 1.194)):
            drifter_face()
        for s, side in SIDES:
            with part('arm'+side, (s*.241, -.152, 1.155)):
                reach(s)


def export(name, builder):
    with part(name) as root:
        builder()
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    objects = [root, *root.children_recursive]
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = root
    glb = OUT / (name+'.glb')
    result = bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', use_selection=True,
        export_yup=True, export_animations=False, export_cameras=False, export_lights=False,
        export_vertex_color='ACTIVE', export_attributes=False, export_materials='EXPORT',
        export_texcoords=False, export_normals=True)
    assert 'FINISHED' in result
    raw = glb.read_bytes()
    magic, version, length, size, kind = struct.unpack_from('<4sIII4s', raw)
    assert (magic, version, length, kind) == (b'glTF', 2, len(raw), b'JSON')
    asset = json.loads(raw[20:20+size])
    assert 'images' not in asset and all('uri' not in b for b in asset['buffers'])
    assert len(asset['materials']) == 1 and asset['materials'][0]['name'] == 'Yard_canvas'
    nodes = sorted(ob['name'] for ob in asset['nodes'])
    required = {name, 'hipL', 'hipR', 'spine', 'head', 'armL', 'armR'}
    if name == 'hero':
        required.update(('pack', 'satchel', 'rifle'))
    assert nodes == sorted(required) and len(asset['meshes']) == len(nodes), nodes
    triangles = 0
    for item in asset['meshes']:
        primitive, = item['primitives']
        assert primitive['material'] == 0 and {'POSITION', 'NORMAL', 'COLOR_0'} <= primitive['attributes'].keys()
        triangles += asset['accessors'][primitive['indices']]['count']//3
    pts = [ob.matrix_world @ v.co for ob in objects for v in ob.data.vertices]
    low = min(v.z for v in pts)
    xyz = [round(max(v[i] for v in pts)-min(v[i] for v in pts), 4) for i in (0, 2, 1)]
    assert abs(low) < .005 and 1.65 < xyz[1] < 1.95 and min(v.y for v in pts) < -1
    if name == 'hero':
        tip = min(pts, key=lambda v: v.y)
        assert abs(tip.y+1.18) < .001 and abs(tip.x+.15) < .041 and abs(tip.z-1.11) < .041
    record = dict(sizeXYZ=xyz, floor=round(low, 4), triangles=triangles, nodes=nodes, bytes=len(raw))
    print('CAST', name, record)
    # Free up identical joint names for the second independent file.
    for ob in objects:
        ob.name = name + '_' + ob.name
    return record


def main():
    policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
    assert policy['sample'] and policy['reviewOnly'] and not policy['externalGeneration'] and not policy['batch']
    assert (ROOT/'art/prompts/mission-cast.md').is_file() and (ROOT/'art/bible'/policy['brief']).is_file()
    OUT.mkdir(exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    record = dict(id='mission-cast-v001', status='review-only', date='2026-12-23',
                  blender=bpy.app.version_string, brief='../../prompts/mission-cast.md',
                  source='../../../tools/blender/mission_cast.py', forward='+Z', up='+Y',
                  material='Yard_canvas', assets={'hero': export('hero', hero), 'infected': export('infected', infected)})
    (OUT/'review.json').write_text(json.dumps(record, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')


if __name__ == '__main__':
    main()
