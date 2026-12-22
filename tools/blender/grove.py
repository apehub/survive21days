"""Saltbay / YARD-A. Alder, its cut state and two patches of verge, in metres."""
from math import cos, sin, tau
from random import Random

from mathutils import Vector
from yardkit import box, ball, rod, mesh, ring


# From the blue underside of a bough to the dry tips of this year's growth.
_GREENS = ('243F40', '305249', '406653', '52785B', '6C8C5D', '869E59',
           'A3B261', 'C0C577', 'D6CF87')
_BARK = '735443'
_FOOT = ((0, 0, 0, .286), (-.016, .012, .136, .235), (-.031, .027, .34, .198))


def _bands(rows, color, smooth=True, wrap=True):
    """Join cross sections; omit the underside of roots lying on the soil."""
    n = len(rows[0])
    faces = []
    for k in range(len(rows) - 1):
        for i in range(n if wrap else n-1):
            a, b = k*n + i, k*n + (i+1) % n
            faces.append((a, b, b+n, a+n))
    mesh([v for row in rows for v in row], faces, color, smooth)


def _limb(nodes, color, n=7, trunk=False):
    # Transport the section along each crook. Horizontal sections on the bole
    # ensure the trunk and the stump fit exactly up to the sloping axe cut.
    path = [Vector(p[:3]) for p in nodes]
    rows = []
    u = Vector((1, 0, 0))
    for j, (p, node) in enumerate(zip(path, nodes)):
        normal = Vector((0, 0, 1)) if trunk else (
            path[min(j+1, len(path)-1)] - path[max(j-1, 0)]).normalized()
        v = normal.cross(u).normalized()
        u = v.cross(normal)
        row = []
        for i in range(n):
            a = tau*i/n + .075*sin(j*1.3)
            r = node[3] * (1 + .073*cos(5*a + j*.3) + .039*sin(3*a))
            q = p + (u*cos(a) + v*sin(a))*r
            if trunk and j == 2:
                q.z += .1*(q.x-p.x) + .06*(q.y-p.y)
            row.append(q)
        rows.append(row)
    _bands(rows, color)

    # Tapered strokes follow individual flutes instead of wrapping like hoops.
    for i in range(n):
        for start in range(i % 2, len(rows)-2, 3):
            end = min(start + 2 + i % 2, len(rows)-1)
            stroke = []
            for j in range(start, end+1):
                p = rows[j][i]
                lift = (p-path[j]).normalized() * min(.004, nodes[j][3]*.04)
                width = .02 if j in (start, end) else .18 + .15*sin(i+j)**2
                stroke.extend([p + lift, p.lerp(rows[j][(i+1) % n], width) + lift])
            mesh(stroke, [(k, k+1, k+3, k+2) for k in range(0, len(stroke)-2, 2)],
                 ('493A36', 'A07752', '553F36')[i % 3], True)
    return rows[-1]


def _roots():
    # Broad buttresses taper to bent surface roots, each with its own profile.
    for angle, reach, width, bend in ((.12, .55, .109, .074), (1.49, .47, .115, -.086),
                                     (2.54, .57, .124, .075), (3.73, .52, .123, -.09),
                                     (4.83, .45, .083, .071), (5.61, .61, .102, -.067)):
        out = Vector((cos(angle), sin(angle), 0))
        side = Vector((-sin(angle), cos(angle), 0))
        rows = []
        for d, s, w, h in ((.145, 0, .86, .294), (.25, .14, 1, .174),
                           (.7*reach, 1, .58, .074), (reach, .39, .1, .009)):
            p = out*d + side*bend*s
            rows.append([p + side*x*w*width + Vector((0, 0, z*h))
                         for x, z in ((-1, 0), (-.55, .72), (.12, 1), (.67, .48), (1, 0))])
        _bands(rows, '624C3E', wrap=False)
        mesh([rows[0][2], rows[1][1], rows[1][2] + Vector((0, 0, .009)), rows[2][2]],
             [(0, 1, 2), (2, 1, 3)], '896746', True)


def _blade(origin, angle, reach, width, rise, arch, color):
    """A folded, cupped blade. Its pointed end may droop below the shoulder."""
    along = Vector((cos(angle), sin(angle), 0)) * reach
    across = Vector((-sin(angle), cos(angle), 0)) * width
    mid = origin + along*.42 + Vector((0, 0, rise*.56 + arch))
    shoulder = origin + along*.78 + across*.14 + Vector((0, 0, rise*.87 + arch*.63))
    mesh([origin, mid-across, mid+across, mid+Vector((0, 0, width*.48)),
          shoulder-across*.69, shoulder+across*.82, origin+along+Vector((0, 0, rise))],
         [(0, 1, 3), (0, 3, 2), (1, 4, 3), (3, 5, 2), (4, 6, 3), (3, 6, 5)], color, True)


def _crown(rng, x, y, z, rx, ry, rz, tone, tilt):
    # Three lobed contours, with a torn, overhanging skirt. Displace the high
    # point independently of the footprint to break up the silhouette in plan.
    n = 14 if rx > .45 else 12
    skirt, edge, shoulder, crest = [], [], [], []
    phase = rng.random()*tau
    for i in range(n):
        a = phase + i*tau/n
        lobe = .13*cos(3*a + phase) + rng.uniform(-.09, .09)
        dx, dy = rx*cos(a), ry*sin(a)
        slope = tilt*cos(a) - .16*sin(a+phase)

        def point(radius, height):
            return Vector((x + dx*radius, y + dy*radius, z + rz*(height + slope*radius)))

        skirt.append(point(.6+lobe, -.71 + .14*sin(a*4)))
        edge.append(point((.84 if i % 2 else 1.06)+lobe, rng.uniform(-.42, .05)))
        shoulder.append(point(.81+lobe, .38 + rng.uniform(-.16, .23)))
        crest.append(point(.43+lobe, .81 + rng.uniform(-.09, .1)))
    _bands([skirt, edge], _GREENS[tone-1])
    _bands([edge, shoulder, crest], _GREENS[tone])
    for contour, height, shade in ((skirt, -.92, tone-2), (crest, 1, tone+1)):
        mesh(contour + [(x + .18*rx, y - .06*ry, z + rz*height)],
             [(i, (i+1) % n, n) for i in range(n)], _GREENS[shade], True)

    # Paired and triple sprays start on the actual contours, not a bounding box.
    for j, i in enumerate(rng.sample(range(n), 6)):
        anchor = (edge, shoulder, crest)[j % 3][i]
        a = phase + i*tau/n
        for k in range(3 if j % 2 else 2):
            size = rng.uniform(.13, .235) * min(1, rx*2.6)
            pitch = (-.38, .24, .45)[j % 3] + rng.uniform(-.22, .22)
            shade = tone + j % 3 + k % 2
            _blade(anchor, a + (k-.8)*.8, size, size*.27, size*pitch, size*.16, _GREENS[shade])


def alder():
    _roots()
    _limb(_FOOT + ((-.076, .012, .73, .168), (-.019, -.019, 1.05, .148),
                   (.095, .009, 1.29, .176), (.052, .084, 1.48, .132),
                   (-.118, .15, 1.75, .115), (-.186, .172, 2.03, .101),
                   (-.07, .138, 2.29, .087), (.084, .027, 2.57, .061),
                   (-.03, .06, 3.21, .018)), _BARK, 12, True)
    # Open fork at the front, arching limb on the right, darker back scaffold.
    _limb(((.03, .03, 1.23, .115), (.31, -.04, 1.49, .113), (.63, -.068, 1.59, .086),
           (.87, -.114, 1.82, .063), (.98, -.06, 2.19, .025)), '805B43', 9)
    _limb(((.59, -.07, 1.58, .058), (.54, -.27, 1.82, .047), (.37, -.61, 2.01, .036),
           (.42, -.86, 2.24, .012)), '624638')
    _limb(((-.09, .13, 1.69, .099), (-.42, .06, 1.78, .082), (-.68, -.035, 1.72, .064),
           (-.92, -.09, 1.88, .045), (-1.04, -.026, 2.11, .016)), '644839', 8)
    _limb(((-.42, .06, 1.77, .056), (-.5, -.22, 1.95, .04), (-.62, -.5, 2.22, .018)), _BARK)
    _limb(((.05, .032, 1.36, .089), (.18, .43, 1.56, .075), (.08, .71, 1.78, .047),
           (-.08, .81, 2.07, .02)), '503E37')
    _limb(((.19, .395, 1.56, .059), (.53, .53, 1.83, .044), (.69, .47, 2.4, .021)), '60473C')
    _limb(((-.17, .15, 1.99, .073), (-.48, .312, 2.2, .052), (-.66, .59, 2.41, .02)), '594138')
    _limb(((-.06, .133, 2.29, .062), (-.25, -.22, 2.4, .044), (-.17, -.59, 2.83, .02)), _BARK)
    # Snapped lower twig with a weathered, pale heart.
    rod((.035, -.08, 1.08), (.198, -.258, 1.22), .085, '5C4438', .058, 8, True)
    rod((.19, -.249, 1.211), (.201, -.261, 1.223), .047, 'C19362', .045, 8)

    rng = Random(2164)
    for pad in (
        (-.03, .72, 2.01, .59, .41, .32, 2, -.12), (-.61, .59, 2.35, .47, .43, .35, 3, .22),
        (.73, .48, 2.39, .45, .47, .37, 3, -.36), (-.89, -.03, 2.02, .43, .43, .31, 3, .24),
        (-.52, -.46, 2.21, .47, .38, .28, 4, .13), (-.95, -.42, 1.94, .24, .29, .19, 3, -.25),
        (.93, -.045, 2.16, .39, .48, .32, 3, -.2), (.57, -.37, 2.4, .51, .45, .34, 4, -.34),
        (.4, -.83, 2.21, .32, .27, .24, 3, .28), (-.45, .196, 2.67, .62, .55, .42, 3, .29),
        (-.18, -.53, 2.75, .53, .46, .36, 4, -.1), (.43, .212, 2.84, .6, .58, .39, 4, -.31),
        (.1, .658, 3.06, .36, .36, .27, 5, .17), (-.56, -.111, 3.01, .38, .4, .27, 5, .33),
        (.36, -.371, 3.06, .43, .38, .286, 5, -.23), (-.06, 0, 3.22, .53, .48, .35, 5, .14),
    ):
        _crown(rng, *pad)


def stump():
    _roots()
    rim = _limb(_FOOT, _BARK, 12, True)
    heart = Vector((.006, .041, .34454))
    prev = rim
    for scale, color in ((.893, '574137'), (.79, 'F4D39B'), (.735, 'B58150'),
                         (.56, 'EAC18A'), (.51, 'BE8957'), (.29, 'E4B67D'), (.23, 'B47947')):
        row = [heart.lerp(p, scale) for p in rim]
        _bands([prev, row], color, False)
        prev = row
    mesh(prev, [tuple(range(len(prev)))], 'D99D62')
    for i, length in ((1, .57), (6, .22), (9, .4)):
        p = rim[i]
        lift = Vector((0, 0, .002))
        mesh([p+lift, p.lerp(rim[i+1], .16)+lift, p.lerp(heart, length)+lift], [(0, 1, 2)], '634434')

    rng = Random(305)
    for _ in range(12):
        a, d = rng.uniform(-2.94, .81), rng.uniform(.385, .66)
        p = Vector((cos(a)*d, sin(a)*d, .002))
        a += rng.uniform(-1.4, 1.4)
        u = Vector((cos(a), sin(a), 0))*rng.uniform(.034, .099)
        v = Vector((-sin(a), cos(a), 0))*rng.uniform(.013, .032)
        mesh([p, p+u, p+u*.79+v, p+u*.31+v*.37+Vector((0, 0, .022))],
             [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)], rng.choice(('E2B681', 'BD8953', 'F1D09A')))


def verge():
    rng = Random(862)
    for x, y, height, count in ((-.186, -.023, .145, 6), (.013, .035, .204, 9), (.205, -.04, .12, 5)):
        for i in range(count):
            a = tau*i/count + rng.uniform(-.25, .25)
            spread = rng.uniform(.25, 1)
            p = Vector((x+.016*cos(a), y+.016*sin(a), 0))
            _blade(p, a, spread*.14, rng.uniform(.016, .029), height*(1-.63*spread**2),
                   height*.23, rng.choice(('446751', '5D7851', '809454', '99A55E', 'A9A362')))
    for x, y, z in ((-.088, .024, .207), (.113, -.09, .163)):
        bud = Vector((x, y, z))
        rod((x*.67, .017, .003), bud, .005, '77854C', .003, 4)
        for i in range(5):
            a = i*tau/5
            u = Vector((cos(a), sin(a), .29))*.027
            v = Vector((-sin(a), cos(a), 0))*.012
            mesh([bud, bud+u*.68-v, bud+u, bud+u*.68+v], [(0, 1, 2, 3)], 'F2E3B4')
        ball(bud + Vector((0, 0, .004)), (.012, .012, .009), 'DBA340', 4, 2)


def stone():
    rng = Random(716)
    for x, y, rx, ry, height, n, color in (
        (-.079, .038, .18, .103, .114, 8, '87908A'), (.134, -.028, .138, .079, .069, 7, '717E7B'),
        (-.177, -.089, .084, .056, .048, 6, 'A8A696'), (.217, .086, .066, .041, .036, 5, '91968B'),
        (-.015, -.132, .044, .028, .026, 5, '7A8988'),
    ):
        foot, lip, top = [], [], []
        for j in range(n):
            a = tau*j/n + rng.uniform(-.23, .23)
            r = rng.uniform(.84, 1.16)
            dx, dy = cos(a)*r, sin(a)*r
            foot.append((x+dx*rx, y+dy*ry, 0))
            lip.append((x+(dx*.97-.04)*rx, y+dy*ry*.96, height*(.61-.16*dx)))
            top.append(Vector((x+(dx*.77+.01)*rx, y+(dy*.77+.09)*ry, height*(.91-.16*dx))))
        _bands([foot, lip], '545E60', False)
        _bands([lip, top], color, False)
        mesh(top, [tuple(range(n))], color)
        if n >= 6:
            # Thin worn edge on the exposed cleavage plane.
            lift = Vector((0, 0, .001))
            mesh([top[-2]+lift, top[-1]+lift, top[-1].lerp(top[2], .12)+lift, top[0]+lift],
                 [(0, 1, 2), (1, 3, 2)], 'C1BDAB')
