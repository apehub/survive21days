"""C1-R01 D3: a single in-camera comparison. See art/prompts/c1-escort.md."""
import json
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from yardkit import append, ball, box, loft, part, rod

SIDES = ((1, 'L'), (-1, 'R'))
INK, BRASS, STEEL, LEATHER = '243039', 'dbb272', 'b3c8c2', '714731'
SHEN, BLUSH, HAIR = 'e8b18a', 'b37159', '30232b'
IVORY, SHADE, WHITE = 'e5eddb', '99c5bd', 'fff6db'
SCRUB, TEAL, TRIM = '307979', '245462', '57c8bd'
YU, TAN, BEARD = 'c38760', '90563e', '483332'
OCHRE, HONEY, TWILL = 'b07037', 'd9964a', '825034'
WOOL, FADE, CANVAS = '3c5266', '698295', 'd7bd8b'


def fabric(rows, color, loop=False):
    """Surface between authored contours; also used for narrow open bindings."""
    n = len(rows[0])
    faces = []
    for i in range(len(rows)-1):
        for j in range(n if loop else n-1):
            a, b = i*n+j, i*n+(j+1) % n
            faces.append((a, b, b+n, a+n))
    append([v for row in rows for v in row], faces, color, True)


def seam(color, *knots, n=5):
    """Sweep a tapering edge along (x, y, z, radius) knots, including rounded bends."""
    points = [Vector(k[:3]) for k in knots]
    u = (points[1]-points[0]).orthogonal().normalized()
    rows = []
    for i, p in enumerate(points):
        t = (points[min(i+1, len(points)-1)] - points[max(i-1, 0)]).normalized()
        v = t.cross(u).normalized()
        u = v.cross(t)
        rows.append([p + knots[i][3]*(u*cos(tau*j/n) + v*sin(tau*j/n)) for j in range(n)])
    fabric(rows, color, True)
    append(rows[0], [tuple(reversed(range(n)))], color, False)
    append(rows[-1], [tuple(range(n))], color, False)


def rim(center, rx, ry, height, tilt, color, n=16):
    x, y, z = center
    fabric([[(x+rx*cos(a), y+ry*sin(a), z+dz+tilt*cos(a))
             for a in (tau*j/n for j in range(n))] for dz in (-height/2, height/2)], color, True)


def portrait(doctor):
    # Eye line, brow, zygoma and chin; the two faces have different jaw and cheek planes.
    z, y = (1.563, -.038) if doctor else (1.662, -.044)
    skin, shade, hair = (SHEN, BLUSH, HAIR) if doctor else (YU, TAN, BEARD)
    jaw, cheek = (.048, .076) if doctor else (.07, .084)
    loft([(z+h, w, d, 0, y+b) for h, w, d, b in (
        (-.099, .025, .035, -.043), (-.084, jaw, .062, -.027), (-.046, cheek-.008, .08, -.014),
        (-.02, cheek, .093, -.001), (.005, cheek, .093, .003), (.025, cheek, .1, .002),
        (.065, .071, .09, .003), (.092, .049, .063, .008), (.102, .02, .031, .012))], skin, 20)
    loft([(z-.043, .012, .009, 0, y-.096), (z-.032, .016, .016, 0, y-.1),
          (z-.018, .011, .011, 0, y-.1), (z+.01, .007, .007, 0, y-.091)], skin, 8)
    for s, _ in SIDES:
        ball((s*cheek, y, z-.017), (.013, .019, .03), skin, 8, 5)
        ball((s*(cheek+.009), y-.007, z-.015), (.005, .011, .018), shade, 6, 4)
        ball((s*.035, y-.081, z-.002), (.021, .009, .009), shade, 8, 4)
        ball((s*.033, y-.087, z-.001), (.015, .004, .006), 'f8d8af', 8, 4)
        ball((s*.03, y-.09, z-.001), (.006, .003, .006), INK, 6, 4)
        seam(hair, (s*.013, y-.094, z+.012, .002), (s*.037, y-.089, z+.017, .004 if doctor else .007),
             (s*.063, y-.064, z+.009, .001))
        seam(INK, (s*.018, y-.09, z+.002, .001), (s*.035, y-.092, z+.005, .0025),
             (s*.054, y-.076, z+.003, .001))
        if not doctor:
            seam(TAN, (s*.017, y-.093, z-.04, .002), (s*.035, y-.085, z-.057, .003),
                 (s*.04, y-.08, z-.072, .001))
            seam(BEARD, (0, y-.098, z-.047, .005), (s*.019, y-.096, z-.05, .008),
                 (s*.037, y-.087, z-.061, .002))
    seam('984e45' if doctor else '643e34', (-.022, y-.09, z-.062, .001), (0, y-.096, z-.06, .004),
         (.023, y-.09, z-.063, .001))


def chignon():
    # Rear hairline drops below the ears; the two banks sweep up from an off-centre part.
    loft([(1.48, .037, .031, 0, .024), (1.518, .069, .065, 0, .016),
          (1.578, .082, .094, 0, -.013), (1.619, .082, .105, 0, -.034),
          (1.66, .063, .085, -.004, -.03), (1.678, .029, .048, -.009, -.019)], HAIR, 18)
    for s, _ in SIDES:
        seam(HAIR, (s*.072, -.075, 1.54, .003), (s*.078, -.064, 1.59, .014),
             (s*.07, .002, 1.629, .021), (0, .057, 1.642, .013), n=7)
        for i, color in enumerate(('533437', '3e2931', '60413e')):
            h = i*.011
            seam(color, (-.021, -.135+h, 1.619+h, .004), (s*.047, -.116+h, 1.61+1.5*h, .015),
                 (s*(.079-h), -.047, 1.612+2*h, .014), (s*.057, .024, 1.626+h, .012),
                 (s*.013, .063, 1.638, .005), n=7)
    rod((0, .04, 1.623), (0, .08, 1.64), .047, TRIM, .044, 16)
    ball((0, .102, 1.641), (.069, .058, .063), HAIR, 14, 8)
    # Interleaved turns around the bun, not a second head or a detached ornament.
    for i, color in enumerate(('533739', '402936', '65443f')):
        a = i*pi/3
        seam(color, *[(.061*cos(t)*cos(a)-.03*sin(t)*sin(a), .099+.06*sin(t),
                       1.641+.059*cos(t)*sin(a)+.03*sin(t)*cos(a), .009)
                      for t in (pi*j/8 for j in range(9))], n=6)


def cloth_cap():
    loft([(1.564, .037, .038, 0, .024), (1.617, .086, .074, 0, .004),
          (1.691, .092, .105, 0, -.033)], BEARD, 16)
    loft([(1.55, .027, .037, 0, -.084), (1.565, .056, .06, 0, -.077),
          (1.587, .073, .071, 0, -.061)], '5a4440', 14)
    for s, _ in SIDES:
        seam('968677', (s*.082, -.076, 1.619, .006), (s*.083, -.069, 1.654, .013),
             (s*.078, -.058, 1.701, .015), n=7)
    loft([(1.688, .099, .116, 0, -.039), (1.72, .108, .125, 0, -.045),
          (1.767, .088, .107, 0, -.054), (1.786, .04, .06, 0, -.054),
          (1.79, .018, .02, 0, -.055)], WOOL, 20)
    rim((0, -.04, 1.699), .106, .122, .022, 0, INK, 20)
    for i in range(6):
        a = tau*i/6
        seam(FADE, (.104*cos(a), -.045+.121*sin(a), 1.712, .002),
             (.096*cos(a), -.05+.116*sin(a), 1.75, .004),
             (.068*cos(a), -.054+.091*sin(a), 1.78, .003), (0, -.055, 1.792, .002))
    ball((0, -.055, 1.792), (.012, .012, .006), FADE, 8, 4)
    # The bill curls down toward the temples. A dark underside is visible from below.
    def bill(t, drop):
        return [(.101*u, -.085-(.057+.1*t)*(1-u*u), 1.711-.01*t-.03*u*u-drop)
                for u in ((j-6)/6 for j in range(13))]
    fabric([bill(0, 0), bill(1, 0)], FADE)
    fabric([bill(1, .009), bill(0, .009)], INK)
    seam(CANVAS, *[(*p, .005) for p in bill(1, .004)])


def scrub_jacket():
    # The overlap and piping cross the full front rather than painting a V on a plane.
    loft([(.849, .176, .122, 0, .003), (.886, .18, .122, 0, 0), (.99, .147, .102, 0, 0),
          (1.112, .132, .101, 0, -.002), (1.24, .157, .115, 0, -.01),
          (1.312, .17, .112, 0, -.009), (1.374, .188, .091, 0, -.002),
          (1.417, .078, .076, 0, -.009)], IVORY, 20)
    rim((0, 0, .867), .181, .125, .014, -.005, SHADE, 20)
    fabric([[(-.006, -.135, 1.268), (0, -.135, 1.268), (.012, -.135, 1.268)],
            [(-.068, -.11, 1.355), (0, -.126, 1.355), (.068, -.11, 1.355)],
            [(-.078, -.081, 1.387), (0, -.101, 1.387), (.078, -.081, 1.387)],
            [(-.064, -.068, 1.418), (0, -.087, 1.418), (.064, -.068, 1.418)]], SCRUB)
    for s, _ in SIDES:
        seam(TEAL, (.007, -.135, 1.264, .011), (s*.075, -.107, 1.355, .014),
             (s*.085, -.071, 1.391, .018), (s*.061, .008, 1.425, .014),
             (0, .067, 1.42, .012), n=7)
        seam(SHADE, (s*.146, -.063, 1.34, .003), (s*.159, -.025, 1.385, .007),
             (s*.163, .048, 1.371, .006), (s*.116, .081, 1.31, .002))
        seam(WHITE, (s*.063, -.092, 1.099, .002), (s*.107, -.07, 1.145, .006),
             (s*.131, -.063, 1.23, .001))
        seam(SHADE, (s*.057, -.118, .88, .003), (s*.117, -.094, .94, .005),
             (s*.138, -.066, .986, .001))
    seam(SHADE, (-.042, -.119, .855, .004), (-.041, -.102, 1.11, .007),
         (-.03, -.127, 1.234, .007), (.018, -.132, 1.278, .009))
    for h, b in ((1.115, -.106), (1.189, -.12), (1.241, -.13)):
        rod((-.022, b, h), (-.022, b-.006, h), .008, STEEL, n=8)
    # Two unequal drapes of a stethoscope and the round silver chest piece.
    for s in (1, -1):
        seam(INK, (0, .072, 1.422, .007), (s*.08, .042, 1.417, .009),
             (s*.102, -.05, 1.404, .009), (s*.106, -.099, 1.351, .008),
             (s*.097, -.123, 1.294, .008), (s*.086, -.123, 1.233-.043*s, .007), n=7)
    rod((.086, -.12, 1.182), (.086, -.141, 1.182), .025, TEAL, .022, 12)
    rod((.086, -.14, 1.182), (.086, -.146, 1.182), .019, STEEL, n=12)
    for s in (1, -1):
        seam(STEEL, (-.086, -.125, 1.285, .006), (-.092+s*.023, -.122, 1.26, .005),
             (-.092+s*.023, -.117, 1.218, .004), (-.092+s*.014, -.117, 1.203, .006))


def medical_bag():
    rim((0, 0, 1.035), .15, .108, .047, 0, TEAL, 20)
    box((.043, -.104, 1.035), (.054, .013, .036), STEEL, .005, (0, 0, .19))
    # Flattened soft-sided pouch with bound gusset, zip flap and fold-down handle.
    box((0, .151, 1.021), (.302, .145, .188), TEAL, .044)
    box((0, .202, 1.018), (.27, .065, .145), TRIM, .027)
    box((0, .225, 1.018), (.212, .034, .102), SCRUB, .015)
    seam(WHITE, (-.145, .171, 1.051, .005), (-.133, .202, 1.071, .007),
         (-.105, .219, 1.09, .006), (.105, .219, 1.09, .006),
         (.133, .202, 1.071, .007), (.145, .171, 1.051, .005))
    seam(TEAL, (-.062, .165, 1.106, .012), (-.05, .168, 1.137, .009),
         (.05, .168, 1.137, .009), (.062, .165, 1.106, .012), n=7)
    for s, _ in SIDES:
        box((s*.084, .238, 1.035), (.022, .014, .075), IVORY, .005)
        box((s*.084, .246, 1.019), (.026, .009, .021), STEEL)
    seam(BRASS, (.105, .219, 1.09, .006), (.116, .233, 1.064, .008), (.113, .235, 1.05, .004))


def chore_coat():
    loft([(.934, .191, .125, 0, .01), (.973, .2, .135, 0, .005),
          (1.049, .181, .129, 0, -.005), (1.166, .195, .148, 0, -.008),
          (1.338, .199, .141, 0, -.004), (1.448, .218, .122, 0, 0),
          (1.493, .18, .096, 0, -.006), (1.521, .083, .08, 0, -.013)], OCHRE, 20)
    rim((0, .006, .959), .202, .139, .035, .007, TWILL, 20)
    seam(TWILL, (0, -.134, .938, .014), (0, -.14, 1.051, .016), (0, -.158, 1.16, .016),
         (0, -.148, 1.339, .015), (0, -.137, 1.41, .013), n=6)
    fabric([[(-.004, -.14, 1.383), (.008, -.14, 1.383)], [(-.09, -.1, 1.468), (.09, -.1, 1.468)],
            [(-.068, -.08, 1.526), (.068, -.08, 1.526)]], WOOL)
    for s, _ in SIDES:
        fabric([[(s*.013, -.15, 1.384), (s*.12, -.121, 1.414)],
                [(s*.062, -.086, 1.519), (s*.139, -.057, 1.498)],
                [(s*.071, .044, 1.521), (s*.133, .051, 1.485)]], LEATHER)
        seam(CANVAS, (s*.013, -.15, 1.384, .003), (s*.12, -.121, 1.414, .005),
             (s*.139, -.057, 1.498, .003))
        seam(TWILL, (s*.137, -.112, 1.154, .004), (s*.089, -.139, 1.1, .01),
             (s*.054, -.133, 1.06, .007))
        seam(HONEY, (s*.162, -.071, 1.043, .002), (s*.119, -.117, 1.011, .008),
             (s*.06, -.126, 1.003, .002))
    for h, b in ((1.015, -.149), (1.109, -.17), (1.22, -.174), (1.331, -.164)):
        rod((0, b+.004, h), (0, b-.004, h), .008, BRASS, n=8)
    fabric([[(-.152, -.097, 1.257), (-.093, -.142, 1.231), (-.044, -.157, 1.25)],
            [(-.152, -.098, 1.354), (-.093, -.139, 1.356), (-.044, -.151, 1.359)]], HONEY)
    seam(TWILL, (-.152, -.1, 1.353, .008), (-.093, -.144, 1.336, .009), (-.044, -.155, 1.35, .01))
    # Broad yoke and a double-stitched lower edge seen when facing the clinic.
    rows = [[(w*sin(a), depth*cos(a)+cy, h-.023*cos(a)) for a in ((j-5)*.26 for j in range(11))]
            for w, depth, cy, h in ((.211, .146, 0, 1.384), (.223, .128, 0, 1.452),
                                    (.182, .101, -.002, 1.503), (.091, .083, -.008, 1.525))]
    fabric(rows, HONEY)
    seam(TWILL, *[(*p, .007) for p in rows[0]])
    seam(CANVAS, *[(x, y+.003, h+.01, .002) for x, y, h in rows[0]])


def flask():
    # Cross-body webbing returns over the shoulder to the same two bottle lugs.
    path = [(-.133, .139, 1.142), (-.192, .042, 1.144), (-.191, -.066, 1.155),
            (-.126, -.14, 1.206), (-.037, -.174, 1.267), (.054, -.157, 1.342),
            (.11, -.135, 1.422), (.143, -.047, 1.51), (.144, .03, 1.512),
            (.132, .101, 1.442), (.056, .153, 1.364), (-.012, .154, 1.276), (-.056, .149, 1.217)]
    rows = []
    for i, (x, y, z) in enumerate(path):
        dx, dz = (-.015, .016) if i < 6 else ((-.021, 0) if i < 9 else (-.015, .016))
        if i < 3:
            dx, dz = 0, .021
        rows.append([(x+dx, y, z+dz), (x-dx, y, z-dz)])
    fabric(rows, CANVAS)
    for j in (0, 1):
        seam(LEATHER, *[(*row[j], .003) for row in rows])
    box((.068, -.162, 1.365), (.054, .013, .037), BRASS, .004, (0, -.69, .08))
    # Inboard of the right elbow sweep, including the projecting cup handle.
    x, y = -.096, .174
    loft([(.95, .052, .052, x, y), (.963, .061, .061, x, y), (1.192, .062, .062, x, y),
          (1.218, .055, .055, x, y), (1.232, .043, .043, x, y)], '426f68', 16)
    for h, r, height, color in ((.969, .063, .024, LEATHER), (1.016, .064, .033, CANVAS),
                                 (1.158, .064, .035, CANVAS), (1.227, .054, .016, STEEL),
                                 (1.26, .053, .056, WOOL), (1.29, .056, .011, STEEL)):
        rod((x, y, h-height/2), (x, y, h+height/2), r, color, n=16, smooth=True)
    seam(STEEL, (x+.047, y+.01, 1.278, .007), (x+.072, y+.01, 1.273, .008),
         (x+.074, y+.01, 1.245, .008), (x+.048, y+.01, 1.24, .007), n=6)
    box((x, y+.063, 1.088), (.036, .014, .192), LEATHER, .005)
    for h in (1.016, 1.158):
        rod((x, y+.064, h), (x, y+.077, h), .008, BRASS, n=8)


def hand(s, wrist, doctor):
    x, y, h = wrist
    skin = SHEN if doctor else YU
    loft([(h-.084, .017, .029, x, y-.033), (h-.063, .021, .042, x, y-.027),
          (h-.026, .025, .035, x, y-.016), (h+.02, .024, .029, x, y)], skin, 10)
    for i, length in enumerate((.074, .081, .076, .06)):
        d, tip = y-.057+i*.019, h-.071-length
        seam(skin, (x, d, h-.061, .011), (x-s*.006, d-.004, tip+.036, .01),
             (x-s*(.017 if doctor else .032), d-.01, tip, .006), n=6)
    seam(skin, (x-s*.007, y-.032, h-.026, .014), (x-s*.02, y-.064, h-.052, .015),
         (x-s*.034, y-.078, h-.088, .009), n=7)


def rolled_sleeve(s):
    x, wrist = s*.236, (s*.234, -.08, .844)
    loft([(.834, .024, .03, wrist[0], -.082), (.911, .034, .038, x, -.061),
          (1.011, .045, .051, x, -.014), (1.068, .041, .045, x, .013),
          (1.175, .05, .056, s*.213, -.001)], SHEN, 12)
    loft([(1.11, .057, .065, s*.227, .008), (1.178, .068, .072, s*.223, .005),
          (1.203, .061, .067, s*.218, -.004), (1.318, .071, .084, s*.2, -.009),
          (1.364, .064, .068, s*.184, -.009), (1.387, .033, .042, s*.17, 0)], IVORY, 14)
    loft([(1.098, .053, .057, s*.23, .01), (1.107, .07, .076, s*.23, .01),
          (1.157, .073, .081, s*.224, .004), (1.17, .066, .075, s*.221, .003)], SHADE, 14)
    rim((s*.228, .007, 1.13), .075, .083, .036, .008*s, WHITE, 14)
    rim((s*.224, .005, 1.157), .074, .082, .012, -.009*s, SCRUB, 14)
    if s > 0:
        rim((x, -.073, .871), .033, .038, .027, .004, TEAL, 12)
        rod((x+.025, -.073, .871), (x+.038, -.073, .871), .02, STEEL, n=10)
        rod((x+.037, -.073, .871), (x+.041, -.073, .871), .015, INK, n=10)
    hand(s, wrist, True)


def canvas_sleeve(s):
    x = .25*s
    loft([(.887, .045, .05, x, -.075), (.961, .072, .078, x, -.055),
          (1.008, .063, .071, x, -.041), (1.105, .07, .077, x, .005),
          (1.157, .077, .08, x, .02), (1.196, .067, .076, x, .018),
          (1.224, .077, .08, s*.242, .011), (1.379, .079, .093, s*.223, 0),
          (1.449, .081, .092, s*.213, 0), (1.487, .05, .054, s*.196, 0),
          (1.493, .025, .032, s*.183, .002)], OCHRE, 14)
    rim((x, -.07, .911), .058, .062, .051, -.005*s, TWILL, 14)
    rim((x, -.067, .93), .063, .067, .014, -.003*s, HONEY, 14)
    rim((x, .016, 1.181), .078, .083, .022, .021*s, TWILL, 14)
    for i, color in enumerate((TWILL, CANVAS)):
        rows = [[(x+s*(r+.003*i)*sin(a), d+(r+.003*i)*cos(a), h+.008*i)
                 for a in (-.61, 0, .69, 1.32)] for h, r, d in
                ((1.083, .077, -.004), (1.157, .083, .02), (1.225, .078, .012))]
        if not i:
            fabric(rows, color)
        else:
            seam(color, *[(*p, .002) for p in rows[0]])
    seam(HONEY, (s*.309, -.056, 1.01, .003), (s*.288, -.086, 1.077, .009),
         (s*.26, -.061, 1.13, .002))
    loft([(.86, .028, .032, x, -.08), (.92, .031, .039, x, -.074)], YU, 10)
    hand(s, (x, -.08, .872), False)


def footwear(x, doctor):
    # A wide toe box, narrower heel and a sloping vamp. Both sole planes touch z = 0.
    def shoe(levels, color):
        rows = [[(x+rx*cos(a)*(1-.18*sin(a)), d+ry*sin(a), h)
                 for a in (tau*i/16 for i in range(16))] for h, rx, ry, d in levels]
        fabric(rows, color, True)
        append(rows[0], [tuple(reversed(range(16)))], color, False)
        append(rows[-1], [tuple(range(16))], color, False)
    shoe([(0, .052, .128, -.054), (.011, .059, .139, -.054),
          (.037, .061, .14, -.054)], SHADE if doctor else INK)
    shoe([(.036, .061, .14, -.054), (.047, .06, .14, -.054)], IVORY if doctor else CANVAS)
    shoe([(.046, .06, .14, -.054), (.076, .059, .131, -.055), (.094, .053, .091, -.027),
          (.132, .047, .064, .004)], TEAL if doctor else LEATHER)
    if doctor:
        seam(TRIM, (x-.048, -.067, .092, .009), (x, -.088, .119, .013),
             (x+.048, -.067, .092, .009))
    else:
        for i in range(3):
            d, h = -.127+.022*i, .096+.01*i
            seam(CANVAS, (x-.041, d+.012, h-.009, .003), (x, d, h, .004), (x+.041, d, h-.009, .003))


def trousers(s, doctor):
    x = s*(.101 if doctor else .114)
    if doctor:
        loft([(.108, .04, .045, x, 0), (.21, .043, .05, x, 0)], IVORY, 10)
        loft([(.154, .051, .059, x, 0), (.211, .064, .07, x, 0), (.25, .056, .064, x, .006),
              (.367, .065, .07, x, -.003), (.453, .063, .068, x, -.029),
              (.49, .072, .074, x, -.026), (.601, .074, .084, x, -.011),
              (.79, .09, .097, s*.088, .002), (.92, .078, .086, s*.087, 0)], SCRUB, 14)
        rim((x, 0, .172), .058, .066, .036, -.006*s, TEAL, 14)
        seam(TRIM, (x+s*.055, .003, .18, .002), (x+s*.066, .002, .36, .004),
             (x+s*.071, -.026, .49, .003), (s*.178, -.004, .808, .003))
    else:
        loft([(.106, .069, .077, x, 0), (.168, .079, .084, x, .009), (.215, .066, .074, x, .003),
              (.396, .079, .083, x, -.004), (.462, .073, .078, x, -.019),
              (.501, .084, .09, x, -.029), (.57, .074, .08, x, -.018),
              (.757, .091, .1, s*.104, -.006), (.914, .1, .108, s*.098, .007),
              (.981, .071, .074, s*.098, .001)], WOOL, 14)
        rim((x, .003, .14), .078, .085, .041, .008*s, FADE, 14)
        seam(FADE, (x-.062, -.056, .458, .003), (x, -.116, .491, .008), (x+.067, -.07, .474, .003))
        seam(INK, (x+s*.068, .009, .176, .003), (x+s*.082, -.026, .503, .004),
             (s*.197, .004, .872, .005))
    footwear(x, doctor)


def shen():
    with part('shen'):
        loft([(.759, .086, .076, 0, .012), (.847, .17, .111, 0, .006),
              (.922, .156, .105, 0, 0), (1.001, .13, .093, 0, 0)], SCRUB, 16)
        for s, side in SIDES:
            with part('shenLeg'+side, (s*.089, 0, .87)):
                trousers(s, True)
        with part('shenTorso', (0, 0, .97)):
            scrub_jacket()
            medical_bag()
            loft([(1.366, .068, .064, 0, -.012), (1.424, .049, .052, 0, -.024),
                  (1.518, .046, .052, 0, -.035)], SHEN, 12)
            with part('shenHead', (0, -.032, 1.455)):
                portrait(True)
                chignon()
            for s, side in SIDES:
                with part('shenArm'+side, (s*.187, -.009, 1.347)):
                    rolled_sleeve(s)


def yu():
    with part('yu'):
        loft([(.813, .106, .074, 0, .009), (.904, .19, .124, 0, .008),
              (.976, .18, .123, 0, .003), (1.077, .155, .104, 0, 0)], WOOL, 16)
        for s, side in SIDES:
            with part('yuLeg'+side, (s*.098, 0, .927)):
                trousers(s, False)
        with part('yuTorso', (0, 0, 1.035)):
            chore_coat()
            flask()
            loft([(1.455, .078, .08, 0, -.012), (1.515, .057, .061, 0, -.028),
                  (1.608, .055, .062, 0, -.039)], YU, 12)
            with part('yuHead', (0, -.038, 1.548)):
                portrait(False)
                cloth_cap()
            for s, side in SIDES:
                with part('yuArm'+side, (s*.214, 0, 1.447)):
                    canvas_sleeve(s)


if __name__ == '__main__':
    policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
    assert policy['sample'] and policy['reviewOnly'] and not policy['batch'] and not policy['externalGeneration']
    assert (ROOT/'art/prompts/c1-escort.md').is_file() and (ROOT/'art/bible'/policy['brief']).is_file()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    shen()
    yu()
    bpy.context.view_layer.update()
    result = bpy.ops.export_scene.gltf(filepath=str(ROOT/'art/review/chapter/escort.glb'),
        export_format='GLB', export_yup=True, export_animations=False, export_cameras=False,
        export_lights=False, export_vertex_color='ACTIVE', export_attributes=False,
        export_materials='EXPORT', export_texcoords=False, export_normals=True)
    assert 'FINISHED' in result
