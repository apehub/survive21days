"""C1-R01 review pair. Run in Blender, see art/prompts/c1-patient.md."""
import json
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'art/review/chapter'
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from yardkit import append, ball, loft, part, rod

SIDES = ((1, 'L'), (-1, 'R'))
SKIN, SHADE, SILVER = 'c99470', '9d644c', 'e3ddc9'
SHIRT, LINEN, KNIT, RIB = '679992', '9eb9a6', 'b77a3c', '764933'
WOOL, GAUZE, EDGE = '3a505d', 'f6edd6', 'cabda2'
SICK, HOLLOW, HAIR = '9eac98', '586760', '322b2c'
FLEECE, FADE, CUFF, DENIM = '9e4939', 'bf684c', '633438', '36454e'
SOLE, INK = '292933', '27252a'


def sheet(rows, color, closed=False, smooth=True):
    """Stitch shaped cloth rows; the first column can also be a torn edge."""
    n = len(rows[0])
    faces = []
    for i in range(len(rows)-1):
        for j in range(n if closed else n-1):
            a, b = i*n+j, i*n+(j+1) % n
            faces.append((a, b, b+n, a+n))
    append([v for row in rows for v in row], faces, color, smooth)


def cord(path, color, n=6):
    """Tapered cloth edges, facial planes and relaxed fingers, in world metres."""
    points = [Vector(k[:3]) for k in path]
    u = (points[1]-points[0]).orthogonal().normalized()
    rows = []
    for i, p in enumerate(points):
        tangent = (points[min(len(points)-1, i+1)] - points[max(0, i-1)]).normalized()
        v = tangent.cross(u).normalized()
        u = v.cross(tangent)
        rows.append([p + path[i][3]*(u*cos(tau*j/n) + v*sin(tau*j/n)) for j in range(n)])
    sheet(rows, color, True)


def binding(center, rx, ry, width, tilt, color, n=16):
    """An oblique winding around a vertical limb, not a horizontal cylinder."""
    x, y, z = center
    rows = []
    for dz, inset in ((-width/2, -.002), (-width*.38, 0), (width/2, 0)):
        rows.append([(x+(rx+inset)*cos(a), y+(ry+inset)*sin(a), z+dz+tilt*cos(a))
                     for a in (tau*i/n for i in range(n))])
    sheet(rows, color, True)


def face(old):
    # Brow, cheek and jaw sections are authored relative to the eye line.
    x, y, z = (0, -.044, 1.615) if old else (-.014, -.092, 1.629)
    skin, shade, hair = (SKIN, SHADE, SILVER) if old else (SICK, HOLLOW, HAIR)

    def p(dx, dy, dz):
        return x+dx, y+dy, z+dz

    def line(knots, color, n=6):
        cord([(*p(a, b, c), r) for a, b, c, r in knots], color, n)

    jaw = .061 if old else .05
    loft([(z+h, rx, ry, x, y+cy) for h, rx, ry, cy in (
        (-.105, .028, .039, -.043), (-.09, jaw, .066, -.023), (-.061, .068, .077, -.014),
        (-.031, .078, .092, 0), (-.012, .082, .098, .004), (.006, .081, .096, .006),
        (.024, .083, .103, .005), (.064, .079, .097, .007), (.09, .06, .076, .01),
        (.108, .023, .037, .011))], skin, 18)
    loft([(z+h, w, d, x, y+b) for h, w, d, b in ((-.043, .014, .01, -.098),
          (-.034, .018, .02, -.102), (-.022, .012, .014, -.102), (.015, .01, .009, -.091))], skin, 10)
    for s, _ in SIDES:
        ball(p(.08*s, 0, -.019), (.012, .019, .032), skin, 8, 5)
        ball(p(.088*s, -.006, -.017), (.005, .011, .018), shade, 7, 4)
        ball(p(.009*s, -.112, -.039), (.005, .004, .003), shade, 6, 4)
        ball(p(.034*s, -.081, -.003), (.022, .01, .007 if old else .014), shade, 9, 5)
        ball(p(.032*s, -.09, -.002), (.014, .003, .003 if old else .005), INK if old else 'dad6ac', 8, 4)
        line([(.009*s, -.097, .012, .002), (.032*s, -.092, .016, .005),
              (.059*s, -.067, .009 if old else .024, .001)], '968c79' if old else HAIR)
        line([(.016*s, -.092, -.012, .001), (.034*s, -.087, -.017, .002),
              (.06*s, -.066, -.011, .001)], shade, 5)
        if old:
            # Fine wire rims have open centres; no opaque goggles over the eyes.
            loop = []
            for i in range(15):
                a = tau*i/14
                loop.append((s*(.034+.026*cos(a)), -.098+.009*cos(a), -.004+.018*sin(a), .002))
            line(loop, '5c473a', 5)
            line([(.059*s, -.089, -.002, .002), (.083*s, -.042, .008, .002),
                  (.084*s, .01, .008, .0015)], '5c473a', 5)
            line([(.015*s, -.095, -.038, .001), (.03*s, -.086, -.05, .002),
                  (.035*s, -.08, -.073, .001)], SHADE, 5)
            line([(0, -.1, -.052, .005), (.015*s, -.098, -.054, .008),
                  (.032*s, -.089, -.063, .002)], SILVER)
        else:
            line([(.06*s, -.064, -.021, .001), (.041*s, -.08, -.034, .004),
                  (.031*s, -.086, -.049, .0008)], '737965', 5)
    if old:
        rod(p(-.009, -.107, -.001), p(.009, -.107, -.001), .002, '5c473a', n=5)
        line([(-.022, -.09, -.067, .001), (0, -.095, -.064, .002),
              (.022, -.09, -.067, .001)], '754b42')
        # Silver crescent around a receding crown, leaving a visible high forehead.
        loft([(z-.054, .053, .046, x, y+.047), (z+.012, .085, .083, x, y+.03),
              (z+.074, .08, .091, x, y+.018), (z+.107, .05, .066, x, y+.017),
              (z+.116, .019, .035, x+.009, y+.013)], 'bbbcb2', 18)
        for s, _ in SIDES:
            line([(.079*s, -.035, -.031, .004), (.08*s, -.032, .014, .014),
                  (.066*s, -.025, .064, .018), (.041*s, .012, .096, .009)], SILVER, 8)
        for i in range(5):
            b = -.037+.022*i
            line([(-.065, b, .07, .005), (-.032, b-.007, .105, .01),
                  (.024, b-.008, .109, .007), (.065, b, .075, .002)], SILVER, 7)
        binding(p(0, .008, .047), .094, .111, .042, -.01, EDGE, 22)
        binding(p(0, .008, .052), .096, .113, .033, .014, GAUZE, 22)
        binding(p(0, .008, .068), .092, .108, .02, -.008, 'e7dfc6', 22)
        sheet([[p(.068, -.087, .019), p(.083, -.055, .017)],
               [p(.055, -.087, .083), p(.079, -.053, .078)]], 'fff7df')
    else:
        ball(p(.003, -.09, -.067), (.03, .009, .019), '694740', 10, 5)
        ball(p(.004, -.095, -.068), (.025, .007, .015), INK, 10, 5)
        line([(-.014, -.101, -.06, .0015), (.001, -.102, -.06, .003),
              (.017, -.099, -.061, .0015)], 'bfae90')
        loft([(z-.049, .05, .043, x, y+.059), (z+.005, .086, .092, x, y+.03),
              (z+.06, .092, .106, x, y+.009), (z+.099, .074, .086, x-.01, y+.006),
              (z+.126, .035, .049, x-.017, y-.001)], HAIR, 15)
        for i in range(13):
            a = tau*i/13
            dx, dy = sin(a), -cos(a)
            end = (.018 if dy < -.5 else -.045) - .015*(i % 3)
            line([(-.035+.023*dx, .04*dy, .116, .018), (.061*dx-.016, .082*dy, .088, .03),
                  (.088*dx, .098*dy+.008, .035, .021),
                  (.084*dx+.021, .113*dy+.007, end, .001)], (HAIR, '443837', '51433c')[i % 3], 6)


def vest():
    # Open the top of the sleeveless knit into a V around the double collar.
    loft([(.985, .165, .116, 0, 0), (1.145, .177, .132, 0, -.014),
          (1.332, .173, .113, 0, -.01), (1.422, .201, .095, 0, 0),
          (1.482, .079, .077, 0, -.021)], SHIRT)
    sections = [(.966, .175, .125, .001, 0), (1.048, .192, .138, -.008, 0),
                (1.131, .189, .147, -.011, 0), (1.268, .183, .132, -.009, 0),
                (1.361, .194, .128, -.003, .28), (1.438, .198, .093, 0, .45),
                (1.47, .112, .083, -.012, .82)]
    rows = []
    for z, rx, ry, y, gap in sections:
        rows.append([(rx*sin(a), y-ry*cos(a), z) for a in (gap+(tau-2*gap)*i/24 for i in range(25))])
    sheet(rows, KNIT)
    binding((0, 0, .991), .186, .135, .053, 0, RIB, 24)
    binding((0, 0, 1.015), .187, .136, .01, 0, 'd6a65c', 24)
    for s, _ in SIDES:
        edge = [row[0 if s > 0 else -1] for row in rows[3:]]
        cord([(*v, .013) for v in edge], RIB, 7)
        cord([(x, y-.012, z, .003) for x, y, z in edge], 'e1b467')
        sheet([[(s*.008, -.114, 1.437), (s*.059, -.144, 1.371)],
               [(s*.046, -.076, 1.489), (s*.108, -.079, 1.439)],
               [(s*.055, .033, 1.483), (s*.104, .028, 1.461)]], LINEN)
        cord([(s*.046, -.153, 1.122, .004), (s*.099, -.143, 1.12, .008),
              (s*.152, -.101, 1.114, .004)], RIB)
        cord([(s*.065, -.146, 1.117, .003), (s*.071, -.146, 1.036, .001)], 'd19c5e')
        cord([(s*.154, -.062, 1.449, .008), (s*.164, 0, 1.458, .011),
              (s*.159, .069, 1.435, .008), (s*.169, .064, 1.326, .004)], RIB)
    cord([(0, -.141, 1.014, .011), (0, -.156, 1.08, .013), (0, -.159, 1.131, .012),
          (0, -.142, 1.268, .011)], RIB)
    for h, d in ((1.04, .159), (1.11, .17), (1.18, .165), (1.25, .155)):
        rod((0, -d+.005, h), (0, -d-.005, h), .009, 'efd28a', n=8)
    for h, d in ((1.196, .13), (1.216, .128)):
        cord([(-.162, .059, h, .003), (-.098, d-.017, h, .004), (0, d, h, .005),
              (.098, d-.017, h, .004), (.162, .059, h, .003)], 'd7a35e')


def hoodie():
    loft([(.93, .153, .108, 0, 0), (1.058, .131, .098, 0, -.002),
          (1.235, .147, .108, -.007, -.004), (1.37, .164, .116, 0, -.024),
          (1.432, .149, .093, 0, -.036), (1.482, .062, .067, -.008, -.045)], 'b5a48a', 16)
    sections = [(.954, .176, .139, 0, .24), (1.056, .159, .117, 0, .18),
                (1.189, .152, .119, 0, .21), (1.336, .186, .136, -.016, .32),
                (1.427, .198, .124, -.022, .44), (1.48, .115, .091, -.04, .72)]
    # Deliberately uneven jacket opening and long torn points at the left hip.
    notches = (-.039, -.114, .022, -.045, .016, -.063, -.031, .012, -.017,
               .023, -.08, .028, -.025, -.053, .009, -.018, .036, -.016, .032,
               -.021, .019, -.044, -.015)
    rows = []
    for z, rx, ry, y, gap in sections:
        row = []
        for i, notch in enumerate(notches):
            a = gap+(tau-2*gap)*i/(len(notches)-1)+.052
            w = .007*sin(5*a+z*11)
            h = z-.019*sin(a) + (notch if not rows else .006*cos(3*a))
            row.append(((rx+w)*sin(a), y-(ry+w)*cos(a), h))
        rows.append(row)
    sheet(rows[1:], FLEECE)
    sheet(rows[:2], '803a35')
    for i in (0, -1):
        cord([(*r[i], .008) for r in rows], CUFF)
        cord([(x, b-.007, z, .003) for x, b, z in (r[i] for r in rows)], 'e2af75')
    for i in (1, 3, 6, 9, 10, 13, 17, 19, 21):
        cord([(*rows[2][i], .001), (*rows[1][i], .011), (*rows[0][i], .002)],
             CUFF if i % 2 else FADE, 5)
    # Folded hood with sun-bleached piping, a collapsed dark throat and two loose ties.
    loft([(1.225, .021, .018, .044, .106), (1.292, .104, .051, .02, .105),
          (1.408, .159, .073, .008, .077), (1.463, .14, .07, 0, .045)], '873934', 16)
    loft([(1.395, .099, .06, 0, .059), (1.47, .132, .074, 0, .042)], '582f32', 16)
    for s, _ in SIDES:
        cord([(s*.071, -.138, 1.395, .011), (s*.109, -.066, 1.458, .034),
              (s*.131, .032, 1.472, .03), (s*.117, .109, 1.404, .025),
              (.045+s*.049, .151, 1.312, .014), (.044, .117, 1.235, .003)], FADE, 8)
        cord([(s*.09, -.115, 1.441, .005), (s*.074, -.151, 1.359, .005),
              (s*.052, -.158, 1.256+s*.046, .003)], 'c69972')
        cord([(s*.145, -.06, 1.186, .003), (s*.09, -.107, 1.094, .008),
              (s*.074, -.111, 1.06, .003)], CUFF)
    # A split in the back exposes a frayed inner seam.
    for i in range(3):
        cord([(-.108+.017*i, .108, 1.341, .001), (-.071+.017*i, .119, 1.253, .008),
              (-.067+.023*i, .115, 1.215, .002)], '563336', 5)


def hand(s, x, y, z, old):
    skin, shade = (SKIN, SHADE) if old else (SICK, HOLLOW)
    loft([(z-.084, .016, .03, x, y-.024), (z-.066, .022, .042, x, y-.024),
          (z-.026, .023, .035, x, y-.012), (z+.012, .024, .028, x, y)], skin, 10)
    for i, reach in enumerate((.073, .084, .077, .059)):
        b = y-.052+.019*i
        tip = z-.078-reach
        spread = (i-1.5)*(.003 if old else .016)
        cord([(x, b, z-.066, .012), (x-s*.004, b+spread, tip+.032, .01),
              (x-s*(.025 if old else .013), b+spread-.009, tip, .006)], skin, 6)
    cord([(x-s*.006, y-.032, z-.025, .016), (x-s*.019, y-.062, z-.052, .014),
          (x-s*.036, y-.067, z-.089, .007)], skin)
    for i in (-1, 1):
        cord([(x+s*.018, y+.008*i, z-.014, .001),
              (x+s*.022, y-.025+.015*i, z-.064, .002)], shade, 5)


def arm(s, side, old):
    shoulder = (.2*s, -.016 if old else -.035, 1.41)
    elbow = (.24*s, .014 if old else -.003, 1.123)
    x, y, h = elbow
    wrist = (.247*s, -.069, .873) if old else (.264*s, -.112-.041*s, .866+.018*s)
    a, b, z = wrist
    with part('arm'+side, shoulder):
        if old:
            loft([(1.091, .051, .057, x, y), (1.133, .069, .063, x, y),
                  (1.19, .056, .068, x, .006), (1.26, .071, .077, s*.225, 0),
                  (1.39, .075, .088, s*.207, -.009), (1.445, .055, .069, s*.202, -.016),
                  (1.461, .033, .038, s*.19, -.01)], SHIRT, 12)
            with part('elbow'+side, elbow):
                loft([(.895, .04, .04, a, b), (.944, .053, .05, a, -.048),
                      (1.034, .062, .06, x, -.017), (1.086, .055, .055, x, .006),
                      (1.118, .066, .065, x, y), (1.164, .042, .047, x, y)], SHIRT, 12)
                binding((x, .004, 1.086), .063, .064, .021, s*.011, LINEN, 12)
                loft([(z-.01, .026, .03, a, b), (z+.063, .034, .037, a, b+.012)], SKIN, 10)
                binding((a, b+.003, .908), .046, .046, .047, -.004*s, LINEN, 12)
                hand(s, *wrist, True)
        else:
            short = s > 0
            loft([(z-.009, .025, .03, a, b), (z+.084, .033, .038, a, b*.71),
                  (1.044, .045, .048, x, b*.34), (1.11, .038, .044, x, y),
                  (1.187, .047, .051, x, -.008), (1.336, .055, .06, s*.213, -.021)], SICK, 10)
            end = 1.298 if short else 1.02
            rows = []
            for level, radius, dx, dy in ((end, .064, .225 if short else .241, -.024),
                    (end+.056, .072, .219 if short else .24, -.011),
                    (1.39, .073, .208, -.032), (1.447-.013*s, .055, .195, -.024),
                    (1.467-.016*s, .026, .177, -.021)):
                row = []
                for j in range(14):
                    angle = tau*j/14
                    tear = (.014, -.083, .023, -.034, .01, -.051, -.018)[j % 7] if not rows and short else 0
                    row.append((dx*s+radius*cos(angle), dy+(radius+.01)*sin(angle), level+tear))
                rows.append(row)
            sheet(rows, FLEECE, True)
            if short:
                for j in (1, 5, 8, 12):
                    cord([(*rows[1][j], .004), (*rows[0][j], .001)], FADE, 5)
            else:
                binding((x, -.026, 1.052), .076, .085, .072, .014, CUFF, 14)
                binding((x, -.026, 1.064), .079, .087, .034, -.016, FADE, 14)
            hand(s, *wrist, False)


def shoe(x, y, old):
    # Asymmetric heel and toe widths, separate welt, textured instep and tongue.
    def profile(rings, color):
        rows = []
        for h, rx, ry, cy in rings:
            rows.append([(x+rx*cos(a)*(1-.13*sin(a)), y+cy+ry*sin(a), h)
                         for a in (tau*i/16 for i in range(16))])
        sheet(rows, color, True)
        append(rows[0], [tuple(reversed(range(16)))], color, False)
        append(rows[-1], [tuple(range(16))], color, False)
    profile([(0, .051, .133, -.055), (.012, .056, .139, -.055), (.032, .057, .14, -.055)], SOLE)
    profile([(.031, .057, .14, -.055), (.043, .058, .139, -.055)], EDGE if old else 'b89d7f')
    profile([(.042, .056, .138, -.055), (.071, .055, .125, -.061),
             (.086, .051, .089, -.026), (.119, .048, .065, .001)], '453c34' if old else '73493b')
    if old:
        cord([(x-.052, y-.045, .091, .004), (x, y-.071, .116, .008),
              (x+.052, y-.045, .091, .004)], '887760')
    else:
        for i in range(3):
            d, h = -.13+.021*i, .084+.013*i
            cord([(x-.041, y+d+.012, h-.008, .003), (x, y+d, h, .004),
                  (x+.041, y+d, h-.009, .003)], 'd0b38b', 5)


def shin(s, old, x, y):
    hurt = old and s < 0
    if hurt:
        loft([(.086, .036, .041, x, y), (.198, .047, .052, x, y),
              (.333, .061, .062, x, -.006), (.46, .055, .062, x, -.017)], EDGE, 12)
        for i in range(7):
            h = .138+.041*i
            r = (.05, .053, .056, .061, .065, .067, .066)[i]
            tilt = (.012 if i % 2 else -.014)
            binding((x, y-.002*i, h), r, r+.004, .061, tilt, (GAUZE, 'e0d6bd')[i % 2], 14)
        binding((x, -.008, .324), .07, .072, .031, .028, 'fff8e1', 14)
        binding((x, -.013, .406), .079, .085, .066, -.008, '607782', 14)
    else:
        dx = .011 if old else 0
        loft([(.088, .039, .042, x, y), (.198, .043, .047, x, y)], '7d8681', 10)
        loft([(.121, .055+dx, .062, x, y), (.163, .061+dx, .065, x, y),
              (.184, .051+dx, .061, x, y), (.267, .061+dx, .063, x, y),
              (.349, .063+dx, .069, x, -.012), (.423, .062+dx, .067, x, -.02)],
             WOOL if old else DENIM, 12)
        binding((x, y, .145), .062+dx, .069, .023, .009*s, '4f6370', 12)
    loft([(.399, .071, .074, x, -.018), (.453, .074, .075, x, -.031),
          (.493, .074, .08, x, -.028), (.541, .06, .066, x, -.023)], WOOL if old else DENIM, 12)
    if not old and s < 0:
        # A narrow irregular opening in the denim with opposing raw edges.
        ball((x, -.105, .48), (.041, .009, .028), HOLLOW, 8, 5)
        for d in (-1, 1):
            cord([(x-.043, -.097, .483+d*.015, .003), (x, -.113, .48+d*.027, .007),
                  (x+.041, -.1, .464+d*.012, .002)], '898e84', 5)
    shoe(x, y, old)


def body(old):
    # The pelvis stays with the floor origin: rotating at the waist must not lift the feet.
    loft([(.79, .09, .069, 0, .015), (.841, .153, .107, 0, .014),
          (.917, .17, .116, 0, .003), (1.024, .146, .104, 0, 0)], WOOL if old else DENIM, 16)
    for s, side in SIDES:
        x, y = s*.108, 0 if old else s*.029
        with part('leg'+side, (s*.093, 0, .9)):
            loft([(.453, .058, .064, x, -.029), (.488, .073, .078, x, -.028),
                  (.572, .077, .083, x, -.017), (.729, .081, .091, x, -.004),
                  (.846, .093, .104, .089*s, 0), (.917, .081, .083, .088*s, .006),
                  (.957, .056, .064, .088*s, 0)], WOOL if old else DENIM, 12)
            cord([(x+s*.072, -.029, .495, .002), (x+s*.082, -.004, .73, .003),
                  (s*.182, 0, .836, .003)], '63737a' if old else '766856', 5)
            if old:
                with part('knee'+side, (x, -.028, .49)):
                    shin(s, True, x, y)
            else:
                shin(s, False, x, y)
    with part('torso', (0, 0, 1)):
        (vest if old else hoodie)()
        front = -.035 if old else -.078
        loft([(1.415, .079, .074, 0, -.016), (1.487, .056, .058, 0, front*.65),
              (1.561, .054, .059, 0, front)], SKIN if old else SICK, 12)
        with part('head', (0, front, 1.51)):
            face(old)
        for s, side in SIDES:
            arm(s, side, old)


def export(name):
    with part(name) as root:
        body(name == 'patient')
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    objects = [root, *root.children_recursive]
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = root
    result = bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')), export_format='GLB',
        use_selection=True, export_yup=True, export_animations=False, export_cameras=False,
        export_lights=False, export_vertex_color='ACTIVE', export_attributes=False,
        export_materials='EXPORT', export_texcoords=False, export_normals=True)
    assert 'FINISHED' in result
    for ob in objects:
        ob.name = name+'_'+ob.name  # Reserve the original joint names for the next file.


if __name__ == '__main__':
    policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
    assert policy['sample'] and policy['reviewOnly'] and not policy['batch'] and not policy['externalGeneration']
    assert (ROOT/'art/prompts/c1-patient.md').is_file() and (ROOT/'art/bible'/policy['brief']).is_file()
    OUT.mkdir(exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    export('patient')
    export('walker')
