"""C1-R01: one local review GLB. Blender: Z up, -Y forward; metres, neutral joints."""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from yardkit import append, ball, box, loft, mesh, part, ring, rod

# Broad fabric masses, dark elastic, bluish cast alloy and a lighter wear edge.
CLOTH = ('798863', '4a6151', 'b4b68a', '33443f')
WEB, TWILL, PAD = '626c51', '9b9f76', '36433c'
RUBBER, GRIP, ALLOY, RIM = '202933', '394652', '667984', 'b2c5bf'
SAND, GOLD, LENS = 'd1bf89', 'efa23d', 'ffcd56'
SHOULDER = .216
GRASP = (-.089, -.386, 1.378)

# Hand-designed blocks on the entire circumference. Rows follow the changing
# section rather than projecting flat patches onto one viewing direction.
FLECKS = (
    '0011122000033311', '0101122000333310', '1100000311112000', '2300003311112200',
    '2331011100000002', '0001111120003111', '0113300122000111', '0003300001112200',
    '1122001111002221', '1100001110003311', '3000110022203333', '3001110002211003',
)


def camouflage(sections, offset=0, axis=None):
    """Join elliptical sections (height, rx, ry, x, y) with solid-colour facets."""
    count = len(FLECKS[0])
    rows = []
    for i, (h, rx, ry, x, y) in enumerate(sections):
        row = []
        for j in range(count):
            a = math.tau * (j + .12 * math.sin(2*i+j)) / count
            point = Vector((x + rx*math.cos(a), y + ry*math.sin(a), h))
            row.append(axis @ point if axis is not None else point)
        if i:
            pattern = FLECKS[(i-1+offset) % len(FLECKS)]
            for j in range(count):
                k = (j+1) % count
                tint = CLOTH[int(pattern[(j+offset) % count])]
                append((rows[-1][j], rows[-1][k], row[k], row[j]), [(0, 1, 2, 3)], tint, False)
        rows.append(row)
    append(rows[0], [tuple(reversed(range(count)))], CLOTH[1], False)
    append(rows[-1], [tuple(range(count))], CLOTH[0], False)


def sleeve(a, b, radii, offset):
    """Tapered elbow folds normal to each arm, including the raised forearm."""
    from mathutils import Matrix
    start, end = Vector(a), Vector(b)
    delta = end - start
    frame = Matrix.Translation(start) @ delta.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    camouflage([(t*delta.length, r, r*.96, 0, 0) for t, r in radii], offset, frame)


def plate(outline, y, deep, tint):
    """Beaked front panel. Outline is in XZ, y is the front rim."""
    n = len(outline)
    pts = [(x, d, z) for d in (y, y+deep) for x, z in outline]
    pts.append((sum(p[0] for p in outline)/n, y-deep*.22, sum(p[1] for p in outline)/n))
    faces = [tuple(range(n, 2*n))]
    for j in range(n):
        k = (j+1) % n
        faces.extend([(j, k, k+n, j+n), (j, k, 2*n)])
    mesh(pts, faces, tint)


def hinge(x, y, z, side, radius):
    # Recess the central fastener in a contrasting housing and gasket.
    for d1, d2, scale, tint in ((-.034, .008, 1, RUBBER), (.007, .021, .84, ALLOY),
                                (.02, .024, .55, GRIP), (.023, .027, .32, SAND)):
        rod((x+side*d1, y, z), (x+side*d2, y, z), radius*scale, tint, n=12)


def boot(s, x, y):
    # Profile shifts from a projecting toe to a narrow, reinforced heel.
    loft([(0, .074, .141, x, y-.041), (.019, .081, .153, x, y-.041),
          (.048, .081, .152, x, y-.041)], RUBBER, 14, False)
    loft([(.039, .08, .149, x, y-.041), (.073, .079, .15, x, y-.042),
          (.102, .075, .137, x, y-.031), (.132, .07, .097, x, y-.002),
          (.19, .067, .075, x, y+.004), (.221, .078, .084, x, y+.004)], '544e43', 14)
    loft([(.044, .069, .069, x, y-.131), (.076, .066, .072, x, y-.13),
          (.102, .055, .055, x, y-.124)], PAD, 12, False)
    for h in (.128, .149, .17):
        rod((x-.039, y-.093, h), (x+.039, y-.093, h+.008), .006, TWILL, n=6)
    box((x, y+.087, .089), (.141, .061, .106), GRIP, .013)
    box((x+s*.075, y+.064, .095), (.033, .104, .07), ALLOY, .009)


def lower_leg(s, knee_y, ankle_y):
    x = s*.14
    boot(s, x, ankle_y)
    camouflage([(.17, .065, .065, x, ankle_y), (.201, .076, .084, x, ankle_y),
                (.235, .085, .086, x, ankle_y), (.258, .076, .079, x, ankle_y),
                (.301, .082, .087, x, ankle_y-.005), (.357, .089, .096, x, ankle_y-.01),
                (.399, .083, .09, x, knee_y+.036), (.435, .077, .08, x, knee_y+.02),
                (.49, .084, .088, x, knee_y)], 4*s)
    for h, y, r in ((.22, ankle_y, .085), (.39, knee_y+.036, .088)):
        loft([(h-.016, r, r+.01, x, y), (h+.016, r, r+.01, x, y)], PAD, 12, False)
    # Ankle fork, telescoping rail and knee pivot stay attached to the boot.
    ankle = (s*.225, ankle_y+.03, .116)
    hub = (s*.236, knee_y, .495)
    rod(ankle, hub, .014, RIM, n=8)
    rod((s*.23, ankle_y+.016, .252), hub, .026, GRIP, .023, n=8)
    rod((s*.242, ankle_y+.012, .259), (s*.249, knee_y+.012, .422), .011, ALLOY, n=6)
    hinge(*ankle, s, .034)
    hinge(*hub, s, .055)
    plate([(x-.069, .542), (x, .565), (x+.069, .542), (x+.077, .478),
           (x+.04, .409), (x-.04, .409), (x-.077, .478)], knee_y-.104, .064, GRIP)
    plate([(x-.051, .526), (x+.051, .526), (x+.046, .469),
           (x, .441), (x-.046, .469)], knee_y-.123, .022, ALLOY)


def leg(s, tag):
    x = s*.112
    knee_y, ankle_y = -.053 - .029*s, .013 - .047*s
    with part('leg'+tag, (x, 0, .91)):
        camouflage([(.471, .075, .078, s*.14, knee_y), (.53, .084, .09, s*.139, knee_y),
                    (.56, .079, .087, s*.137, knee_y+.011), (.599, .094, .103, s*.132, knee_y+.023),
                    (.65, .091, .1, s*.129, knee_y*.42), (.707, .097, .107, s*.126, knee_y*.34),
                    (.76, .105, .115, s*.121, knee_y*.25), (.803, .106, .118, s*.12, 0),
                    (.853, .11, .124, x, .003), (.915, .102, .122, x, 0),
                    (.959, .087, .101, x, 0)], 3*s)
        loft([(.623, .096, .11, s*.129, knee_y*.45), (.664, .098, .112, s*.129, knee_y*.43)], PAD, 12, False)
        hip, mid, knee = (s*.235, 0, .91), (s*.249, .033, .683), (s*.236, knee_y, .495)
        rod(hip, mid, .029, GRIP, .024, 8)
        rod(mid, knee, .017, RIM, n=8)
        rod((s*.246, .01, .634), knee, .025, ALLOY, .023, 8)
        rod((s*.229, .062, .878), (s*.245, .058, .683), .012, SAND, n=8)
        hinge(*mid, s, .033)
        if s < 0:
            # Rigid open-mouth holster and strap, no duplicate pistol mesh.
            box((-.201, -.096, .746), (.082, .104, .226), RUBBER, .019, (.18, 0, -.29))
            box((-.205, -.11, .732), (.085, .101, .149), GRIP, .014, (.18, 0, -.29))
            box((-.196, -.077, .849), (.09, .117, .039), WEB, .009, (.18, 0, -.29))
            box((-.197, -.074, .87), (.056, .086, .009), RUBBER, .003, (.18, 0, -.29))
            rod((-.254, -.126, .782), (-.24, -.126, .782), .016, SAND, n=8)
        else:
            box((.174, -.106, .722), (.119, .074, .142), WEB, .018, (0, 0, .36))
            box((.18, -.127, .766), (.124, .053, .061), TWILL, .009, (0, 0, .36))
            box((.186, -.149, .737), (.03, .014, .051), PAD, .003, (0, 0, .36))
        with part('knee'+tag, (s*.14, knee_y, .495)):
            lower_leg(s, knee_y, ankle_y)


def pelvis():
    loft([(.827, .162, .104, 0, .018), (.91, .209, .135, 0, .004),
          (.975, .184, .132, 0, 0), (1.038, .169, .116, 0, 0)], PAD, 16)
    loft([(.945, .199, .144, 0, 0), (1.022, .193, .137, 0, 0)], RUBBER, 16, False)
    box((0, -.144, .986), (.115, .03, .057), ALLOY, .008)
    box((0, -.161, .986), (.063, .014, .034), GRIP, .004)
    for s in (-1, 1):
        for x in (.085, .144):
            box((s*x, -.132 if x < .1 else -.101, .983), (.026, .025, .079), WEB, 0, (0, 0, s*.53))
        rod((s*.122, .161, 1.005), (s*.232, .014, .907), .039, GRIP, n=8)
        rod((s*.189, 0, .912), (s*.227, 0, .912), .062, PAD, n=10)
        hinge(s*.235, 0, .91, s, .067)


def back_frame():
    # Dual shoulder yoke, cushions and exposed struts; no solid rucksack in the seat.
    for h in (1.072, 1.396):
        box((0, .167, h), (.327, .066, .058), GRIP, .012)
    box((0, .153, 1.233), (.123, .075, .289), PAD, .021)
    for h in (1.13, 1.18, 1.23, 1.28, 1.33):
        box((0, .194, h), (.094, .018, .018), ALLOY)
    for s in (-1, 1):
        x = s*.127
        rod((x, .166, 1.0), (x, .166, 1.436), .031, ALLOY, n=8)
        rod((x, .166, 1.054), (x, .166, 1.282), .042, GRIP, n=8)
        rod((s*.16, .162, 1.073), (s*.16, .162, 1.292), .012, RIM, n=8)
        rod((x, .166, 1.402), (s*.194, .045, 1.47), .041, GRIP, n=8)
        hinge(x, .166, 1.424, s, .05)
        box((x, .206, 1.292), (.079, .049, .232), WEB, .015)
        box((x, .205, 1.127), (.079, .048, .064), TWILL, .009)
        box((x, .214, 1.402), (.068, .032, .021), GOLD, .004)
        rod((x, .163, 1.02), (x, .238, .98), .032, ALLOY, n=8)
        hinge(x, .233, .984, s, .038)
    with part('carryMount', (0, .31, 1.01)):
        box((0, .311, .991), (.322, .183, .038), PAD, .014)
        for s in (-1, 1):
            rod((s*.132, .231, .976), (s*.132, .38, .967), .021, GRIP, n=8)
            box((s*.101, .312, .991), (.037, .188, .041), TWILL, .005)
        rod((-.14, .388, .981), (.14, .388, .981), .019, ALLOY, n=8)


def carrier():
    camouflage([(1., .161, .122, 0, 0), (1.046, .17, .128, 0, 0),
                (1.112, .164, .118, 0, -.004), (1.196, .182, .131, 0, -.007),
                (1.271, .194, .14, 0, -.013), (1.341, .213, .14, 0, -.015),
                (1.407, .234, .129, 0, -.021), (1.451, .228, .116, 0, -.023),
                (1.487, .198, .102, 0, -.022), (1.526, .092, .08, 0, -.027)], 1)
    loft([(1.12, .186, .144, 0, -.005), (1.223, .209, .154, 0, -.008),
          (1.36, .223, .153, 0, -.012), (1.414, .207, .143, 0, -.016)], PAD, 14, False)
    plate([(-.106, 1.451), (.106, 1.451), (.17, 1.366), (.153, 1.148),
           (.117, 1.104), (-.117, 1.104), (-.153, 1.148), (-.17, 1.366)], -.174, .087, GRIP)
    plate([(-.092, 1.412), (.092, 1.412), (.132, 1.352), (.118, 1.28),
           (-.118, 1.28), (-.132, 1.352)], -.201, .027, '536358')
    for s in (-1, 1):
        box((s*.139, -.024, 1.488), (.078, .239, .056), WEB, .013, (0, s*.19, 0))
        box((s*.143, -.137, 1.41), (.068, .04, .187), TWILL, .01, (.25, -s*.13, 0))
        box((s*.136, -.169, 1.424), (.072, .035, .04), ALLOY, .006)
        box((s*.137, -.19, 1.423), (.031, .015, .019), RUBBER)
        box((s*.197, -.021, 1.195), (.077, .123, .141), WEB, .012)
        box((s*.201, -.021, 1.24), (.086, .131, .051), PAD, .009)
    for x in (-.1, 0, .1):
        box((x, -.196, 1.189), (.087, .066, .155), WEB, .012)
        box((x, -.219, 1.237), (.093, .044, .057), TWILL, .008)
        box((x, -.238, 1.194), (.023, .009, .081), PAD)
    # Paired rescue bars, not rank insignia.
    box((0, -.206, 1.361), (.133, .012, .043), RUBBER, .004)
    for x in (-.034, .034):
        box((x, -.214, 1.361), (.049, .009, .022), SAND)
    loft([(1.471, .109, .105, 0, -.029), (1.524, .114, .115, 0, -.026),
          (1.576, .089, .081, 0, -.033)], PAD, 14)
    back_frame()


def helmet():
    # A high-cut shell exposes both ear cups and sits above the goggles.
    camouflage([(1.707, .13, .151, 0, -.042), (1.733, .138, .155, 0, -.04),
                (1.759, .134, .153, 0, -.038), (1.788, .128, .146, 0, -.037),
                (1.811, .113, .125, 0, -.036), (1.833, .083, .101, 0, -.035),
                (1.846, .05, .065, 0, -.035), (1.85, .027, .033, 0, -.035)], 5)
    loft([(1.704, .136, .159, 0, -.044), (1.724, .142, .166, 0, -.046),
          (1.735, .14, .161, 0, -.044)], GRIP, 18, False)
    box((0, .111, 1.742), (.126, .048, .062), PAD, .012)
    box((0, .138, 1.745), (.071, .014, .021), GOLD, .004)
    for s in (-1, 1):
        box((s*.126, -.024, 1.743), (.04, .154, .043), PAD, .008, (0, s*.22, .02*s))
        box((s*.143, -.018, 1.741), (.015, .098, .023), TWILL, .004)
        for d in (-.055, .049):
            rod((s*.134, d, 1.737), (s*.122, -.014, 1.661), .008, ALLOY, n=6)
        ball((s*.109, -.022, 1.658), (.042, .062, .072), RUBBER, 12, 7)
        ball((s*.132, -.02, 1.657), (.027, .051, .056), WEB, 10, 7, False)
        rod((s*.152, -.021, 1.658), (s*.162, -.021, 1.658), .026, PAD, n=8)
        # Crown webbing leaves a wide field of visible block camouflage.
        rod((s*.066, -.138, 1.792), (s*.062, -.059, 1.837), .009, TWILL, n=6)
        rod((s*.062, -.059, 1.837), (s*.063, .045, 1.821), .009, TWILL, n=6)
    rod((-.14, -.034, 1.648), (-.128, -.157, 1.581), .006, ALLOY, n=6)
    rod((-.128, -.157, 1.581), (-.039, -.191, 1.582), .006, ALLOY, n=6)
    ball((-.04, -.19, 1.582), (.026, .015, .014), RUBBER, 8, 5)
    # Separate amber emitter; no light objects or baked highlights in the asset.
    box((0, -.18, 1.765), (.116, .058, .073), RUBBER, .013)
    rod((0, -.193, 1.765), (0, -.227, 1.765), .042, ALLOY, n=12)
    ring((0, -.229, 1.765), .034, .006, GOLD, (math.pi/2, 0, 0), 12)
    with part('beacon', (0, -.23, 1.765)) as lamp:
        rod((0, -.223, 1.765), (0, -.234, 1.765), .03, LENS, n=12)
    glow = lamp.data.materials[0].copy()
    glow.name = 'Amber_lens'
    shader = glow.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Emission Color'].default_value = (1, .28, .012, 1)
    shader.inputs['Emission Strength'].default_value = .86
    lamp.data.materials[0] = glow


def head():
    with part('head', (0, -.03, 1.532)):
        loft([(1.519, .066, .074, 0, -.047), (1.55, .078, .092, 0, -.052),
              (1.602, .098, .102, 0, -.049), (1.654, .103, .108, 0, -.043),
              (1.721, .099, .103, 0, -.042), (1.767, .072, .073, 0, -.035)], 'b47f5c', 16)
        loft([(1.51, .072, .091, 0, -.043), (1.548, .094, .104, 0, -.052),
              (1.586, .101, .116, 0, -.046), (1.616, .098, .108, 0, -.049)], PAD, 14, False)
        plate([(-.047, 1.596), (0, 1.639), (.047, 1.596), (.034, 1.558),
               (0, 1.542), (-.034, 1.558)], -.171, .04, '4a574c')
        for s in (-1, 1):
            box((s*.054, -.143, 1.665), (.115, .049, .073), RUBBER, .018, (0, .078*s, .405*s))
            box((s*.057, -.165, 1.666), (.093, .023, .049), '235262', .009, (0, .078*s, .405*s))
            box((s*.067, -.174, 1.678), (.043, .006, .007), '89c5b8', 0, (0, .078*s, .405*s))
        helmet()


def rifle():
    with part('rifle', GRASP):
        x = GRASP[0]
        box((x, -.175, 1.437), (.073, .063, .139), RUBBER, .012)
        box((x, -.252, 1.465), (.065, .164, .072), GRIP, .01)
        rod((x, -.176, 1.385), (x, -.321, 1.453), .021, GRIP, n=8)
        box((x, -.423, 1.46), (.079, .238, .099), ALLOY, .012)
        box((x, -.424, 1.481), (.084, .197, .027), GRIP, .005)
        box((x, -.388, 1.367), (.044, .059, .139), RUBBER, .008, (-.19, 0, 0))
        box((x, -.496, 1.359), (.059, .086, .16), GRIP, .011, (-.16, 0, 0))
        box((x, -.521, 1.264), (.061, .085, .059), RUBBER, .008, (-.36, 0, 0))
        box((x, -.646, 1.466), (.074, .233, .078), PAD, .011)
        for s in (-1, 1):
            for d in (.563, .615, .667, .719):
                box((x+.037*s, -d, 1.47), (.006, .031, .016), RUBBER)
        box((x, -.538, 1.509), (.047, .434, .016), RUBBER)
        box((x, -.429, 1.527), (.049, .079, .029), GRIP, .004)
        rod((x, -.382, 1.551), (x, -.472, 1.551), .033, RUBBER, n=10)
        rod((x, -.472, 1.551), (x, -.475, 1.551), .025, '478387', n=10)
        rod((x, -.747, 1.469), (x, -.937, 1.469), .019, ALLOY, n=10)
        box((x, -.761, 1.501), (.029, .041, .079), GRIP, .004)
        with part('rifleTip', (x, -.979, 1.469)):
            rod((x, -.901, 1.469), (x, -.977, 1.469), .029, GRIP, n=10)
            rod((x, -.977, 1.469), (x, -.979, 1.469), .017, RUBBER, n=10)


def sidearms():
    x = GRASP[0]
    with part('pistol', GRASP):
        box((x, -.386, 1.368), (.046, .061, .143), GRIP, .007, (-.204, 0, 0))
        box((x, -.454, 1.433), (.051, .23, .047), RUBBER, .006)
        box((x, -.455, 1.468), (.056, .231, .052), ALLOY, .008)
        box((x, -.542, 1.498), (.014, .018, .016), GOLD, .002)
        for d in (.361, .376, .391):
            box((x, -d, 1.471), (.058, .006, .033), GRIP)
        with part('pistolTip', (x, -.58, 1.468)):
            rod((x, -.568, 1.468), (x, -.58, 1.468), .017, RUBBER, n=10)
    with part('blade', GRASP):
        # Forward-curving rescue cutter, bright edge and a short cross guard.
        rod((x, -.368, 1.291), (x, -.408, 1.455), .023, GRIP, n=8)
        rod((x, -.353, 1.443), (x, -.454, 1.468), .017, GOLD, n=8)
        section = [(-.391, 1.47), (-.458, 1.537), (-.569, 1.604), (-.724, 1.585),
                   (-.635, 1.508), (-.462, 1.468), (-.43, 1.442)]
        pts = [(x+w, y, z) for w in (-.012, .012) for y, z in section]
        n = len(section)
        mesh(pts, [tuple(range(n)), tuple(range(n, n*2))] +
             [(j, (j+1)%n, (j+1)%n+n, j+n) for j in range(n)], RIM)
        rod((x, -.43, 1.483), (x, -.573, 1.572), .017, ALLOY, n=6)
        rod((x, -.573, 1.572), (x, -.69, 1.578), .016, ALLOY, .007, 6)


def arm(s, tag):
    shoulder = (s*SHOULDER, -.022, 1.441)
    elbow = (.157, -.303, 1.311) if s > 0 else (-.245, -.141, 1.204)
    wrist = (-.018, -.552, 1.386) if s > 0 else (-.132, -.332, 1.351)
    with part('arm'+tag, shoulder):
        sleeve(shoulder, elbow, [(0, .07), (.1, .084), (.25, .085), (.41, .072),
                                (.61, .078), (.81, .066), (.89, .072), (1, .062)], 2*s)
        ball(shoulder, (.087, .088, .083), WEB, 12, 7, False)
        ball((s*.237, -.016, 1.474), (.082, .093, .052), GRIP, 12, 6, False)
        box((s*.247, -.016, 1.519), (.037, .103, .012), SAND, .004, (0, .155*s, 0))
        ball(elbow, (.07, .073, .068), PAD, 10, 6, False)
        sleeve(elbow, wrist, [(0, .062), (.16, .072), (.29, .062), (.48, .065),
                              (.64, .055), (.86, .053), (1, .045)], 5*s)
        a, b = Vector(elbow), Vector(wrist)
        rod(a.lerp(b, .79), b, .056, GRIP, .049, 10)
        rod(a.lerp(b, .82), a.lerp(b, .88), .057, TWILL, .055, 10)
        if s > 0:
            ball((-.065, -.599, 1.403), (.071, .064, .045), RUBBER, 12, 7)
            for d in (.558, .583, .608, .633):
                rod((-.117, -d, 1.394), (-.133, -d, 1.455), .013, PAD, n=7)
            rod((-.028, -.553, 1.41), (-.038, -.637, 1.454), .017, WEB, n=8)
        else:
            ball((-.103, -.379, 1.373), (.064, .06, .052), RUBBER, 12, 7)
            for h in (1.343, 1.365, 1.387, 1.409):
                rod((-.123, -.415, h), (-.064, -.422, h), .012, PAD, n=7)
            rod((-.069, -.35, 1.404), (-.046, -.391, 1.388), .017, WEB, n=8)
            rifle()
            sidearms()


def build():
    control = ROOT/'art/bible'
    policy = json.loads((control/'control.json').read_text(encoding='utf-8'))['local3D']
    assert policy['sample'] and policy['reviewOnly'] and not policy['batch'] and not policy['externalGeneration']
    assert (control/policy['brief']).is_file() and (ROOT/'art/prompts/c1-operator.md').is_file()
    assert bpy.app.version == (5, 2, 1), bpy.app.version_string
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    with part('operator') as root:
        pelvis()
        for s, tag in ((1, 'L'), (-1, 'R')):
            leg(s, tag)
        with part('torso', (0, 0, 1.01)):
            carrier()
            head()
            arm(1, 'L')
            arm(-1, 'R')
    bpy.context.view_layer.update()
    objects = [root, *root.children_recursive]
    corners = [obj.matrix_world @ Vector(v) for obj in objects for v in obj.bound_box]
    low = [min(p[i] for p in corners) for i in range(3)]
    high = [max(p[i] for p in corners) for i in range(3)]
    assert abs(low[2]) < .001 and abs(high[2]-1.85) < .01 and high[0]-low[0] < .7, (low, high)
    triangles = sum(len(p.vertices)-2 for obj in objects for p in obj.data.polygons)
    target = ROOT/'art/review/chapter/operator.glb'
    target.parent.mkdir(exist_ok=True)
    result = bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', export_yup=True,
                                       export_animations=False, export_cameras=False, export_lights=False,
                                       export_vertex_color='ACTIVE', export_attributes=False,
                                       export_materials='EXPORT', export_texcoords=False, export_normals=True)
    assert 'FINISHED' in result, result
    print('C1 operator v001:', len(objects), 'nodes,', triangles, 'triangles,', target.stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
