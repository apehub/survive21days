"""Salt Bay / the old pump hall and the precast blocks at the loading lane."""
from math import atan2, cos, hypot, pi, sin

from yardkit import box, ball, rod, mesh, ring


INK = '253138'
RECESS = '17212a'
IRON = '43575a'
EDGE = '829794'
LIME = 'd8c9a7'
CHALK = 'f0dbaf'
STONE = '989887'
BASE = '677573'
RED = 'a44632'
OXIDE = '854432'
OAK = 'cb9056'
COPPER = 'c17a41'
BRASS = 'edae57'
TEAL = '407773'
PATINA = '75a397'


def _press(profile, travel, color):
    """Extrude a closed planar section, including along the fall of the roof."""
    n = len(profile)
    dx, dy, dz = travel
    points = list(profile) + [(x+dx, y+dy, z+dz) for x, y, z in profile]
    faces = [tuple(reversed(range(n))), tuple(range(n, n*2))]
    for a in range(n):
        b = (a+1) % n
        faces.append((a, b, b+n, a+n))
    mesh(points, faces, color)


def _brace(x, z, end_x, end_z, y, depth, width, color):
    dx, dz = end_x-x, end_z-z
    box(((x+end_x)/2, y, (z+end_z)/2), (hypot(dx, dz), depth, width), color,
        .007, rot=(0, -atan2(dz, dx), 0))


def _hall():
    # Deep loading bay, recessed pockets for the two sliding doors. No plinth
    # or collision lip out in front of the threshold at y = -1.20.
    box((0, .103, .04), (3.09, 2.118, .08), BASE, .024)
    box((0, -1.036, .034), (1.691, .298, .068), BASE, .016)
    box((0, .35, 1.142), (3.02, 1.54, 2.144), LIME, .014)
    box((0, .35, .312), (3.05, 1.57, .495), BASE, .018)
    box((0, -.447, 1.037), (1.53, .07, 1.94), RECESS)
    box((0, -.773, .088), (1.49, .807, .04), IRON)
    box((0, -1.13, .055), (1.46, .14, .11), STONE, .018)
    for s in (-1, 1):
        box((s*1.131, -.594, 1.132), (.758, .399, 2.16), LIME)
        box((s*1.134, -.61, .312), (.767, .39, .48), BASE)
        box((s*.75, -.765, 1.038), (.061, .656, 1.932), INK)
        box((s*.782, -1.114, 1.035), (.134, .172, 2.07), CHALK, .013)
        box((s*.782, -1.122, .208), (.169, .184, .416), IRON, .011)
        box((s*.68, -.492, 1.002), (.058, .032, 1.79), '344046')
        box((s*.455, -.859, .111), (.046, .507, .009), EDGE)
        for y, depth in ((-.987, .423), (1.022, .262)):
            box((s*1.487, y, 1.096), (.182, depth, 2.192), STONE, .014)
            box((s*1.487, y, .287), (.223, depth+.032, .574), IRON, .017)
            box((s*1.487, y, .56), (.24, depth+.053, .087), EDGE, .01)
            box((s*1.487, y, 2.087), (.225, depth+.037, .23), OXIDE, .012)
        box((s*1.534, .058, 2.126), (.136, 2.308, .163), INK, .01)
        for y in (-.697, .843):
            _brace(s*1.519, 1.803, s*1.717, 2.16, y, .113, .086, OAK)

    # Gable ends share the roof pitch, with a belt course behind the track.
    _press([(-1.51, -1.159, 2.065), (1.51, -1.159, 2.065),
            (1.51, -1.159, 2.225), (0, -1.159, 2.678),
            (-1.51, -1.159, 2.225)], (0, 2.277, 0), LIME)
    box((0, -.82, 2.098), (2.99, .74, .179), IRON, .009)
    box((0, -1.197, 2.042), (3.094, .069, .068), INK, .009)
    box((0, -1.23, 2.059), (3.09, .02, .025), EDGE)
    for s in (-1, 1):
        _brace(s*.82, 2.187, s*1.41, 2.187, -1.169, .044, .073, OXIDE)
        _brace(s*.32, 2.57, s*.792, 2.184, -1.169, .05, .066, RED)
        for x in (.782, 1.487):
            box((s*x, -1.202, 1.343), (.114, .026, .305), OXIDE, .009)
            box((s*x, -1.219, 1.336), (.081, .016, .137), OAK, .004)
            for z in (1.231, 1.455):
                rod((s*x, -1.209, z), (s*x, -1.226, z), .017, INK, n=6)
        for x in (.79, 1.492):
            rod((s*x, -1.225, 2.04), (s*x, -1.247, 2.04), .022, BRASS, n=6)


def _loading_doors():
    for s in (-1, 1):
        box((s*1.107, -.804, 1.035), (.614, .045, 1.908), '4b3330')
        for i, paint in enumerate((RED, 'b75439', '943b2d', RED, 'ad503a')):
            box((s*(.865+i*.121), -.838, 1.035), (.115, .048, 1.873), paint, .004)
        for z in (.316, 1.742):
            box((s*1.106, -.884, z), (.619, .059, .107), OXIDE, .007)
            for x in (.882, 1.333):
                rod((s*x, -.91, z), (s*x, -.925, z), .022, EDGE, n=8)
        _brace(s*.867, .36, s*1.345, 1.696, -.882, .046, .092, 'cb6743')
        box((s*.898, -.882, 1.075), (.067, .057, .277), INK, .007)
        rod((s*.898, -.919, .982), (s*.898, -.919, 1.17), .024, BRASS)
        # Chips on the exposed edge of a board, not a repeated surface pattern.
        for x, z, length in ((1.308, 1.066, .254), (.976, 1.39, .122), (1.17, .211, .083)):
            _press([(s*(x+u), -.866, z+v*length) for u, v in
                    ((0, 0), (.025, .14), (.019, 1), (.009, .61), (.004, .76))],
                   (0, .009, 0), OAK)

    # Five swept blades inset in the gable; the lamp points out and down.
    rod((0, -1.15, 2.409), (0, -1.194, 2.409), .208, INK, n=24)
    ring((0, -1.198, 2.409), .187, .022, COPPER, (pi/2, 0, 0), 24)
    for i in range(5):
        a = 2*pi*i/5
        _press([(u*cos(a)-v*sin(a), -1.201, 2.409+u*sin(a)+v*cos(a)) for u, v in
                ((.02, -.014), (.135, -.07), (.16, -.009), (.129, .043), (.03, .017))],
               (0, .015, 0), EDGE)
    rod((0, -1.191, 2.409), (0, -1.225, 2.409), .049, BRASS, .037, n=12)
    rod((0, -1.148, 2.233), (0, -1.203, 2.204), .062, INK)
    rod((0, -1.263, 2.127), (0, -1.19, 2.209), .135, COPPER, .051, n=18)
    ring((0, -1.263, 2.127), .132, .011, BRASS, (-.727, 0, 0), 18)
    ball((0, -1.29, 2.094), (.09, .09, .09), 'ffcf76', 16, 10)


def _stack():
    # The smaller buckled equipment case sits askew on a slatted shipping crate.
    x, y = -1.114, -1.139
    box((x, y, .265), (.525, .439, .51), '71482f', .015)
    for i, paint in enumerate(('aa6b40', 'b37a49', '98633e', 'b57841')):
        box((x, y, .092+i*.113), (.544, .45, .106), paint, .005)
    for s in (-1, 1):
        box((x+s*.226, y, .268), (.084, .479, .536), OAK, .006)
        box((x, y, .261+s*.226), (.551, .474, .068), OAK, .005)
        for z in (.047, .486):
            rod((x+s*.224, -1.374, z), (x+s*.224, -1.38, z), .015, INK, n=7)
    _brace(x-.189, .066, x+.189, .448, -1.368, .024, .075, 'dca569')
    for z, size, paint in ((.669, (.416, .348, .27), '687467'),
                           (.8, (.443, .361, .067), '8f9572')):
        box((x, y, z), size, paint, .017, rot=(0, 0, -.119))
    for s in (-1, 1):
        box((x+s*.116, y-s*.014, .691), (.043, .37, .289), IRON, .006, (0, 0, -.119))
        box((x+s*.116-.022, y-s*.014-.184, .761), (.053, .017, .068), BRASS, .004)


def _roof():
    # Thick dark eaves below genuinely folded sheets. Both slopes carry several
    # sheet gauges and staggered repairs rather than a high-frequency tile grid.
    start, pitch = -1.264, .328
    panels = (TEAL, '52887e', '497e78', '4e847d', TEAL, '568d83', '487b74', '4a827c')
    for s in (-1, 1):
        _press([(0, -1.251, 2.661), (0, 1.351, 2.661), (0, 1.351, 2.747),
                (0, -1.251, 2.747)], (s*1.729, 0, -.5187), INK)
        for i in range(8):
            y = start+pitch*i
            _press([(0, y+u, 2.758+v) for u, v in (
                (0, -.026), (.326, -.026), (.326, .039), (.296, .039), (.271, 0),
                (.033, 0), (.015, .014), (0, .014))], (s*1.741, 0, -.5223), panels[i*s])
            if i in (0, 2, 3, 5, 7):
                _brace(s*.192, 2.74, s*1.74, 2.2756, y+.31, .026, .008, PATINA)
        for y in (-1.269, 1.364):
            _brace(0, 2.71, s*1.744, 2.1868, y, .032, .122, TEAL)
            _brace(0, 2.766, s*1.744, 2.2428, y, .032, .032, PATINA)
        # Open, hemmed rain gutter with three retaining straps.
        _press([(s*x, -1.27, z) for x, z in (
            (1.665, 2.202), (1.699, 2.103), (1.796, 2.103), (1.825, 2.236),
            (1.805, 2.236), (1.781, 2.128), (1.713, 2.128), (1.685, 2.202))],
            (0, 2.65, 0), IRON)
        for y in (-1.068, .012, .994):
            box((s*1.745, y, 2.153), (.148, .063, .121), COPPER, .009)

    # Paint loss follows the direction of water running from seams to gutter.
    for s, x, y, length, width in ((1, 1.28, -1.047, .443, .089), (1, .53, .339, .62, .052),
                                    (1, 1.38, .365, .332, .095), (-1, 1.11, -.755, .601, .08),
                                    (-1, 1.52, .831, .214, .132), (-1, .29, -.465, .315, .061)):
        for scale, dz, paint in ((1, .004, OXIDE), (.55, .007, COPPER)):
            _press([(s*(x+u*length), y+v*width*scale, 2.758-.3*(x+u*length)+dz)
                    for u, v in ((0, 0), (.33, -.39), (.28, -.89), (.63, -.31),
                                 (1, -.52), (.87, .22), (.39, .18), (.44, .39))],
                   (0, 0, -.011), paint)

    # Full ridge flashing, then raised clerestory over only the central bays.
    _press([(x, -1.277, z) for x, z in ((-.142, 2.724), (0, 2.777), (.142, 2.724),
            (.142, 2.773), (0, 2.826), (-.142, 2.773))], (0, 2.651, 0), PATINA)
    box((0, .145, 2.801), (.594, 1.69, .322), INK, .014)
    for s in (-1, 1):
        for i in range(5):
            box((s*.297, -.524+i*.334, 2.865), (.021, .295, .131),
                ('598184', '496c75', '719999', '608988', '45656a')[i])
        box((s*.3, .145, 2.782), (.086, 1.697, .052), COPPER, .004)
        for j in range(3):
            box((0, .145+s*.849, 2.823+.05*j), (.455, .056, .023), EDGE, rot=(s*.34, 0, 0))
    _press([(x, -.771, z) for x, z in ((-.388, 2.932), (0, 2.994), (.388, 2.932),
            (.388, 3.005), (0, 3.067), (-.388, 3.005))], (0, 1.834, 0), '4c8078')
    for y in (-.752, .14, 1.035):
        for s in (-1, 1):
            _brace(0, 3.067, s*.388, 3.005, y, .049, .023, PATINA)

    # Mushroom extractor with a sloping boot and a rolled rain cap.
    x, y = -.921, .785
    box((x, y, 2.505), (.491, .453, .077), IRON, .014, (0, -atan2(.3, 1), 0))
    rod((x, y, 2.48), (x, y, 2.769), .156, COPPER, .128, n=16)
    ring((x, y, 2.746), .136, .019, BRASS)
    rod((x, y, 2.748), (x, y, 2.877), .119, INK, n=16)
    rod((x, y, 2.834), (x, y, 2.917), .204, TEAL, .094, n=16)
    ring((x, y, 2.839), .199, .013, PATINA)


def _walls():
    for s in (-1, 1):
        # Recessed blue industrial glass, masked by iron glazing bars.
        box((s*1.519, .075, 1.573), (.067, 1.181, .661), INK, .014)
        box((s*1.552, .075, 1.573), (.016, 1.093, .569), '41616b')
        for y in (-.426, .176):
            _press([(s*1.563, y+dy, z) for dy, z in
                    ((0, 1.298), (.119, 1.298), (.414, 1.845), (.186, 1.845))],
                   (-s*.009, 0, 0), '547b80')
        for y in (-.202, .075, .352):
            box((s*1.568, y, 1.573), (.034, .037, .602), IRON)
        box((s*1.573, .075, 1.648), (.044, 1.129, .039), IRON)
        box((s*1.552, .075, 1.221), (.137, 1.216, .067), STONE, .008)
        box((s*1.563, .075, 1.936), (.223, 1.26, .061), TEAL, .01, (0, s*.17, 0))
        # Damaged plaster above the flood line, with a few thin lime remnants.
        for y, z, width in ((-.338, .58, .42), (.482, .557, .281), (-.709, 1.067, .139)):
            _press([(s*1.515, y+width*dy, z+dz) for dy, dz in
                    ((0, 0), (.095, .121), (.31, .083), (.34, .06), (.721, .11),
                     (.658, .034), (1, .049), (.91, -.029), (.407, -.012), (.256, .02))],
                   (-s*.011, 0, 0), STONE)

    box((0, 1.125, 1.401), (1.846, .081, .947), INK, .014)
    for i in range(7):
        box((0, 1.184, 1.035+i*.119), (1.732, .112, .051),
            TEAL if i != 2 else IRON, .006, (.39, 0, 0))
    for x in (-.872, 0, .872):
        box((x, 1.219, 1.399), (.058, .074, .927), RED, .006)
    box((0, 1.158, 1.911), (2.017, .227, .093), OXIDE, .01)
    for s in (-1, 1):
        _brace(s*.92, 2.123, s*1.411, 1.593, 1.163, .094, .125, OAK)
        box((s*.966, 1.139, .504), (.213, .108, .993), STONE, .013)


def _plant():
    # A flanged copper return line with a handwheel facing the service lane.
    x = 1.654
    path = [(x, -.565, .064), (x, -.565, .847), (x, -.455, .957),
            (x, .58, .957), (x, .708, .829), (x, .708, .393), (1.474, .708, .393)]
    for a, b in zip(path, path[1:]):
        rod(a, b, .075, COPPER, n=12)
    for p in path[1:-1]:
        ball(p, (.078, .078, .078), COPPER, 10, 6)
    rod((x, -.565, 0), (x, -.565, .082), .133, IRON, n=12)
    for y, z in ((-.565, .222), (-.565, .762), (.708, .507), (.708, .789)):
        rod((x, y, z-.042), (x, y, z+.042), .094, IRON, n=12)
        ring((x, y, z+.038), .091, .012, BRASS)
    for y in (-.412, -.117, .411):
        rod((x, y-.031, .957), (x, y+.031, .957), .114, BRASS, n=12)
    ball((x, -.257, .957), (.104, .138, .115), OXIDE)
    rod((x, -.257, .957), (1.817, -.257, .957), .054, BRASS, .032, n=6)
    ring((1.783, -.257, .957), .205, .029, 'c3442c', (0, pi/2, 0), 20)
    for i in range(5):
        a = 2*pi*i/5
        rod((1.783, -.257, .957), (1.783, -.257+.203*sin(a), .957+.203*cos(a)), .016, RED)

    # Downspout and cabling are on the other elevation from the pump.
    rod((-1.716, 1.049, .223), (-1.716, 1.049, 2.134), .068, TEAL, n=12)
    rod((-1.716, 1.035, .264), (-1.716, 1.257, .099), .071, TEAL, n=12)
    for z in (.346, 1.692):
        box((-1.675, 1.049, z), (.233, .164, .073), IRON, .01)
    box((-1.583, -.039, .702), (.175, .812, .883), IRON, .025)
    box((-1.682, -.039, .702), (.058, .747, .812), '829489', .012)
    box((-1.723, -.291, .768), (.051, .047, .21), INK, .006)
    for i in range(4):
        box((-1.715, .064, .443+.077*i), (.04, .382, .034), IRON, .005, (0, .41, 0))
    for y, color in ((.001, BRASS), (.159, RED)):
        rod((-1.702, y, .954), (-1.734, y, .954), .046, color)
    for i in range(2):
        y = -.596-i*.102
        z = .731+i*.105
        rod((-1.598, -.404, z), (-1.598, y, z), .029, COPPER)
        rod((-1.598, y, z-.027), (-1.598, y, 2.097), .029, COPPER)
        box((-1.553, y, 1.577), (.156, .08, .064), INK, .009)


def depot():
    _hall()
    _loading_doors()
    _stack()
    _roof()
    _walls()
    _plant()


def barrier():
    # The casting has two real through-slots for forks, a steep shoulder and
    # a shallow batter above. End faces stop at the 1.8-unit mating planes.
    def cast(left, right, section, paint):
        _press([(left, y, z) for y, z in section], (right-left, 0, 0), paint)

    for left, right in ((-.9, -.585), (-.36, .36), (.585, .9)):
        cast(left, right, ((-.279, 0), (.279, 0), (.3, .026), (.3, .09),
                           (-.3, .09), (-.3, .026)), BASE)
    cast(-.894, .894, ((-.3, .09), (.3, .09), (.3, .151), (.15, .341),
                   (.111, .712), (.085, .736), (-.085, .736), (-.111, .712),
                   (-.15, .341), (-.3, .151)), 'b0ac98')
    for s in (-1, 1):
        # Paint follows the actual two rakes and is chipped at the upper edge.
        def paint(points, offset, color):
            _press([(x, s*(.15-(z-.341)*.039/.371+offset), z) for x, z in points],
                   (0, -s*.007, 0), color)

        paint(((-.842, .366), (.842, .366), (.842, .686), (-.842, .686)), .003, INK)
        for i in range(6):
            x = -.838+.281*i
            paint([(x+dx, z) for dx, z in ((0, .367), (.139, .367), (.27, .685),
                  (.215, .685), (.192, .635 if i in (1, 4) else .672), (.183, .685),
                  (.131, .685))], .006, 'e7ad3d' if i != 4 else 'd99a32')
        for x, z, length in ((-.41, .432, .086), (.057, .512, .074), (.593, .617, .101)):
            paint(((x, z), (x+length, z+.016), (x+.053, z-.025), (x+.023, z-.01)), .009, STONE)
        for x in (-.751, .751):
            rod((x, s*.235, .21), (x, s*.264, .234), .034, BASE, n=8)
            rod((x, s*.255, .226), (x, s*.266, .236), .019, INK, n=8)
        # Rust bleed under the lifting eyes; rings sink halfway into the crown.
        box((s*.55, 0, .735), (.209, .108, .016), OXIDE, .004)
        ring((s*.55, 0, .732), .074, .014, '9e532d', (pi/2, 0, 0), 16)
        rod((s*.891, 0, .521), (s*.9, 0, .521), .06, BASE, n=10)
        rod((s*.892, 0, .221), (s*.9, 0, .221), .047, BASE, n=10)
