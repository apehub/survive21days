"""C1-R01, one review scene. blender -b --factory-startup --python-exit-code 1 -P tools/blender/c1_clinic.py"""
import json
import sys
from math import cos, hypot, pi, sin, tau
from pathlib import Path
from random import Random

import bpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from yardkit import append, box, mesh, part, rod

# Plan coordinates follow clinic.ts: east, south, elevation in metres.
rng = Random(212407)
INK, STEEL, EDGE = '253538', '486063', '91a8a2'
TEAL, JADE, MINT = '276463', '438580', '80aca0'
CREAM, BONE, GOLD = 'eee0ba', 'c9c8b1', 'ecab50'
GLASS, SLATE, OXIDE = '34515b', '657775', '9c5539'


def block(x, z, h, w, d, height, paint, bevel=0, rot=(0, 0, 0)):
    box((x, -z, h), (w, d, height), paint, bevel, rot)


def tube(a, b, r, paint, end=None, n=8):
    rod((a[0], -a[1], a[2]), (b[0], -b[1], b[2]), r, paint, end, n)


def press(profile, travel, paint):
    """Folded sheet, stamped seat or body panel. Keep the ends closed."""
    n = len(profile)
    faces = [tuple(reversed(range(n))), tuple(range(n, n*2))]
    for i in range(n):
        j = (i+1) % n
        faces.append((i, j, j+n, i+n))
    dx, dz, dh = travel
    mesh([(x, -z, h) for x, z, h in profile] + [(x+dx, -z-dz, h+dh) for x, z, h in profile], faces, paint)


def patch(points, paint, y):
    # Planar marks use a single face, also on sloped roof panels. Wind up.
    area = sum(x*v-z*u for (x, z), (u, v) in zip(points, points[1:]+points[:1]))
    if area > 0:
        points = points[::-1]
    append([(x, -z, y(z) if callable(y) else y) for x, z in points], [tuple(range(len(points)))], paint, False)


def tile(x, z, w, d, paint, h=0, angle=0):
    c, s = cos(angle)*.5, sin(angle)*.5
    patch([(x+c*u-s*v, z+s*u+c*v) for u, v in [(-w, -d), (-w, d), (w, d), (w, -d)]], paint, h)


def stripe(a, b, width, paint, h):
    x, z = a
    u, v = b
    k = .5*width/hypot(u-x, v-z)
    dx, dz = (z-v)*k, (u-x)*k
    patch([(x+dx, z+dz), (u+dx, v+dz), (u-dx, v-dz), (x-dx, z-dz)], paint, h)


def paper(x, z, a):
    tile(x, z, .225, .31, 'd7ceb3', .005, a)
    for t, color in ((-.096, '8f6750'), (.03, '9a9b8e')):
        tile(x-t*sin(a), z+t*cos(a), .15, .031, color, .007, a)


def floor():
    tile(0, 0, 12, 10, '84948e', -.005)
    for i in range(-6, 7):
        for j in range(-5, 6):
            w = .49 if abs(i) == 6 else .986
            d = .49 if abs(j) == 5 else .986
            tint = rng.choice(('acb9ac', 'b0bcaf', 'b2bdaf', 'b2bcad') if j <= 0 else
                              ('c0beaa', 'bdbca7', 'c5c2ad', 'c3c0ae'))
            tile(i if abs(i) < 6 else i*5.75/6, j if abs(j) < 5 else j*4.75/5, w, d, tint)
    for s in (-1, 1):
        tile(s*5.39, 0, .14, 8.92, JADE, .001)
        tile(0, s*4.41, 10.63, .1, JADE, .001)
        tile(-1.9+s*1.12, 1.08, .12, .54, TEAL, .002)
    # Dark ribbed foot-wipes, no steps; a carbon copy left in the clean zone.
    for x, z in ((0, 4.24), (3, -4.28)):
        tile(x, z, 1.44, .74, STEEL, .002)
        for j in range(-2, 3):
            tile(x, z+j*.125, 1.34, .064, '647975', .003)
    for x, z in ((-3.48, 3.94), (-3.28, 3.71), (.74, -1.96), (.92, -2.06), (1.36, -1.75)):
        paper(x, z, rng.uniform(-.9, .9))
    for x, z in ((-1.4, 3.5), (-.44, 2.2), (.3, 3.9), (3.2, -3.62), (4.98, -.45)):
        for _ in range(4):
            tile(x+rng.uniform(-.2, .2), z+rng.uniform(-.3, .3), .036, rng.uniform(.1, .31), '9eaa9d', .002, .38)


def street():
    asphalt, tar, line, yellow = '596265', '3c474d', 'c3c3ab', 'cd9d50'
    tile(0, 0, 24, 24, asphalt, -.018)
    # Sidewalk meets a service alley at the back. Round off the southwest corner.
    corner = [(-6.32-1.38*cos(i*pi/16), 5.36+1.38*sin(i*pi/16)) for i in range(9)]
    patch([(-7.7, -8), *corner, (7.7, 6.74), (7.7, -8)], '939891', -.008)
    for i in range(-4, 5):
        x, z = i*1.62, i*1.55-.7
        tile(x, -6.48, 1.6, 2.94, rng.choice(('989d94', '999d94', '949990')), -.004)
        if abs(i) < 4:
            tile(x, 5.8, 1.6, 1.59, rng.choice(('adae9e', 'a7a99e', 'aaac9d')), -.004)
        for s in (-1, 1):
            tile(s*6.78, z, 1.53, 1.53, rng.choice(('9fa399', '9da197', '999d93')), -.003)
    for x in (-7.73, 7.73):
        tile(x, -1.29, .16, 13.3, '777e7b', -.002)
        for i in range(11):
            tile(x, -7.32+1.2*i, .13, 1.16, 'b4b4a4', .001)
    for i in range(12):
        tile(-5.72+1.16*i, 6.74, 1.128, .18, 'bdbca8' if i not in (3, 4) else '9e9480', 0)
        tile(-7.01+1.27*i, -8, 1.23, .16, 'a5a79b', 0)
    for i, (a, b) in enumerate(zip(corner, corner[1:])):
        stripe(a, b, .18, 'bdbba7' if i % 2 else 'acafa2', .001)
    stripe((7.72, 5.34), (7.72, 6.82), .16, 'abac9f', 0)
    # Worn pedestrian crossing and textured dropped kerb.
    for i in range(6):
        z = 7.22+i*.84
        a, b = -3.32+rng.uniform(-.05, .14), -.48+rng.uniform(-.1, .07)
        patch([(a, z-.23), (a+.5, z-.23), (a+.46, z-.14), (a+.71, z-.22),
               (b, z-.22), (b, z+.17), (b-.35, z+.23), (a, z+.2)], line, -.009)
        for _ in range(8):
            tile(rng.uniform(a, b), z+rng.uniform(-.21, .21), rng.uniform(.035, .21), .038, asphalt, -.002)
    for i in range(9):
        tile(-3.2+i*.32, 6.48, .30, .29, 'cfa361', 0)
        for j in (-1, 0, 1):
            tile(-3.2+i*.32+j*.076, 6.48, .029, .209, 'a68555', .002)
    for i in range(5):
        tile(-9.91, -10.43+i*3.62, .11, 1.97, yellow, -.01)
        tile(-9.89, 2.06+i*.8, 3.13, .4, 'b2b4a4', -.006)
    for x in (-9.24, -10.78):
        tile(x, 1.14, 1.45, .16, line, -.007)
    for x in (-10.8, -6.63, 1.31, 5.24, 9.13):
        tile(x, 10.92, 2.28, .11, yellow, -.008)
    # Vehicle bays, an old resurfacing patch and braking marks that end at the wheels.
    for x in (1.49, 6.62, 11.73):
        tile(x, 8.31, .09, 2.49, line, -.006)
    tile(6.61, 9.53, 10.24, .08, line, -.006)
    patch([(7.2, -.9), (10.78, -1.22), (10.98, 1.89), (8.4, 1.69), (7.26, 2.2)], '515b5d', -.012)
    for i in range(5):
        tile(10.19, -6.4+i*2.55, 3.5, .089, 'a1a695', -.007)
    for s in (-1, 1):
        z = 8.175+.79*s
        trail = [(5.29, z), (6.86, z+.06), (8.42, z+.36), (9.34, z+.59), (11.85, z+.91)]
        for i, (a, b) in enumerate(zip(trail, trail[1:])):
            stripe(a, b, .147, (tar, '444f52', '4a5658', '525d60')[i], -.003)
            stripe(a, b, .028, asphalt, -.001)
    for x, z in ((-8.17, -3.3), (7.13, 7.14), (-4.16, 7.1), (2.16, -8.44)):
        tile(x, z, .69, .42, tar, -.003)
        for j in range(-3, 4):
            tile(x+.085*j, z, .046, .34, '707976', 0)
    for x, z in ((-8.84, 8.45), (4.54, -10.59), (8.94, 2.82)):
        for r, c, y in ((.42, tar, -.005), (.38, SLATE, -.003), (.34, '475456', -.001)):
            patch([(x+r*cos(i*pi/9), z+r*sin(i*pi/9)) for i in range(18)], c, y)
        for j in range(-2, 3):
            tile(x, z+.112*j, .57-.071*abs(j), .048, '707975', .001)
    # Repair seams branch locally, with small flakes of paint and dead leaves at drains.
    for x, z in ((-6.31, 8.65), (3.21, 10.51), (-10.62, -7.54), (8.65, -.4), (-4.71, -10.22)):
        for i in range(8):
            q = x+rng.uniform(.12, .38), z+rng.uniform(-.21, .21)
            stripe((x, z), q, .042-i*.003, tar, .002)
            if i in (2, 6):
                stripe((x, z), (x-.23, z+.34), .017, tar, .002)
            x, z = q
    for x, z in ((-7.43, 6.46), (6.22, 6.75), (-4.28, 6.94), (-7.71, -2.94), (2.44, -8.1), (5.98, -5.65)):
        for _ in range(19):
            u, v, w = x+rng.uniform(-.65, .65), z+rng.uniform(-.38, .38), rng.uniform(.04, .14)
            patch([(u-w, v-.01), (u, v+.047), (u+w*.32, v-.039)], rng.choice(('86714a', 'b7894c', '76764c', '67725c')), .003)
    for x, z, a in ((6.51, 8.91, .5), (6.57, 8.53, -.3), (7.23, 8.08, .9), (-5.71, 5.22, 1), (-5.44, 5.33, .4)):
        paper(x, z, a)


def lantern(x, z, y):
    # Two squat battery lanterns with the same amber diffuser and arched wire handle.
    for h, r, c in ((0, .076, INK), (.055, .063, 'ffd27b'), (.215, .078, OXIDE)):
        tube((x, z, y+h), (x, z, y+h+(.16 if h == .055 else .055)), r, c, n=10)
    for s in (-1, 1):
        tube((x+s*.056, z, y+.239), (x+s*.044, z, y+.348), .011, STEEL, n=6)
    tube((x-.044, z, y+.348), (x+.044, z, y+.348), .012, INK, n=6)


def window(x, z, width, blind, recessed=False):
    # The narrow rear window has a deep interior sill for the first lantern.
    face = z-.084 if recessed else z
    block(x, face, 1.65, width, .019 if recessed else .162, 1.16, INK)
    block(x, face, 1.65, width-.11, .023 if recessed else .172, 1.058, GLASS)
    for s in (-1, 1):
        block(x+s*width*.242, z, 1.65, .044, .185, 1.11, EDGE)
    block(x, z, 1.65, .065, .196, 1.11, STEEL)
    block(x, z, 1.085, width+.14, .2, .083, BONE)
    block(x, z, 2.19, width+.08, .194, .076, TEAL)
    for i in range(blind):
        block(x, z, 2.1-i*.102, width-.1, .197, .071, '94a8a1' if i % 2 else '7c9892', rot=(0, .016, 0))
    depth = .026 if recessed else .176
    for u in (-.39, .07):
        press([(x+width*u+dx, face-depth/2, 1.14+dh) for dx, dh in ((0, 0), (.12, 0), (.48, .88), (.36, .88))],
              (0, depth, 0), '54717a')


def wall(west, east, z, height=3.04, recess=None):
    x, w = (west+east)/2, east-west
    if recess:
        lo, hi = recess
        for a, b in ((west, lo), (hi, east)):
            block((a+b)/2, z, height/2, b-a, .14, height, 'cec8af')
        for a, b in ((0, 1.09), (2.19, height)):
            block((lo+hi)/2, z, (a+b)/2, hi-lo, .14, b-a, 'cec8af')
    else:
        block(x, z, height/2, w, .14, height, 'cec8af')
    block(x, z, .52, w, .153, .99, '77a39b')
    for h, depth, t, color in ((.1, .183, .2, STEEL), (.95, .17, .066, TEAL), (1.02, .167, .048, BONE),
                               (height-.075, .20, .15, STEEL), (height-.022, .184, .048, EDGE)):
        block(x, z, h, w, depth, t, color)
    for s in (-1, 1):
        block(x+s*(w/2-.055), z, height/2, .11, .199, height, JADE)


def envelope():
    with part('wallSouth'):
        for s in (-1, 1):
            wall(*sorted((.75*s, 5.8*s)), 4.9)
            window(s*3.3, 4.9, 2.72, 2 if s == -1 else 4)
    with part('wallNorth'):
        wall(-5.8, 2, -4.9, recess=(-.79, 1.69))
        wall(4, 5.8, -4.9)
        window(-3.55, -4.9, 2.8, 5)
        window(.45, -4.9, 2.48, 1, recessed=True)
        lantern(-.37, -4.891, 1.126)
        block(4.94, -4.813, 1.62, .96, .02, .84, '617671')
        for i in range(5):
            block(4.94, -4.807, 1.35+.13*i, .84, .014, .066, EDGE)
    for s, name in ((-1, 'wallWest'), (1, 'wallEast')):
        with part(name):
            x = s*5.9
            block(x, 0, 1.52, .151, 10, 3.04, 'c4c3ad')
            block(x, 0, .52, .164, 10, 1.01, MINT)
            block(x, 0, .11, .186, 10, .22, STEEL)
            block(x, 0, .97, .186, 10, .082, JADE)
            block(x, 0, 2.974, .2, 10, .142, STEEL)
            for z in (-4.85, -1.78, .82, 4.85):
                block(x, z, 1.52, .196, .284, 3.04, 'b7b299')
                block(x, z, .34, .2, .291, .68, SLATE)
            for z in (-3.4, -.46, 2.85):
                block(x, z, 1.87, .17, 1.53, .89, INK)
                block(x, z, 1.87, .18, 1.41, .76, GLASS)
                for i in (-1, 0, 1):
                    block(x, z+i*.43, 1.87, .19, .05, .8, EDGE)
    with part('divider'):
        wall(-5.8, -3, .8, 2.56)
        wall(-.8, 5.8, .8, 2.56)
        # The queue board is only an in-world patchwork of pinned slips, not HUD text.
        block(1.41, .879, 1.66, 2.1, .016, .92, STEEL)
        block(1.41, .888, 1.66, 1.99, .008, .82, 'a16e45')
        for i, c in enumerate((CREAM, 'dbb678', BONE, 'e6d0a2', 'b3c9c4')):
            block(.69+i*.34, .894, 1.75-(i % 3)*.088, .26, .006, .405, c, rot=(0, i*.04-.08, 0))


def doors():
    for name, x, z, w in (('front', 0, 4.9, 1.5), ('rear', 3, -4.9, 2)):
        with part(name):
            block(x, z, 1.175, w, .084, 2.35, INK)
            for s in (-1, 1):
                u = x+s*w*.25
                block(u, z, 1.18, w/2-.039, .106, 2.29, TEAL if name == 'front' else SLATE)
                block(u, z, 1.58, w/2-.19, .12, 1.006, INK)
                block(u, z, 1.58, w/2-.24, .125, .94, '51747b')
                block(u, z, 1.32, w/2-.08, .129, .094, CREAM)
                block(u, z, .224, w/2-.1, .119, .28, EDGE)
                for side in (-1, 1):
                    block(x+s*.085, z+side*.075, 1.058, .041, .05, .39, GOLD)


def roof():
    # Door heads belong to the roof: no floating lintels left when cutting the scene away.
    for x, z, w in ((0, 4.9, 1.5), (3, -4.9, 2)):
        block(x, z, 2.695, w, .17, .69, JADE)
        block(x, z, 2.43, w, .191, .16, STEEL)
    block(0, 0, 3.105, 12, 10, .15, INK)
    for s in (-1, 1):
        press([(-6, 0, 3.71), (-6, s*5, 3.21), (-6, s*5, 3.17), (-6, 0, 3.17)], (12, 0, 0), TEAL)
        for j in range(16):
            x = -6+.75*j
            pigment = rng.choice(('467f79', '46837b', '4a877d', '48847b', '468078'))
            press([(x+dx, 0, y) for dx, y in ((0, 3.688), (.75, 3.688), (.75, 3.734), (.065, 3.734),
                                              (.042, 3.782), (0, 3.782))], (0, s*5, -.5), pigment)
        block(0, s*4.941, 3.146, 12, .116, .19, STEEL)
        block(0, s*4.955, 3.224, 12, .09, .04, EDGE)
        for x in (-5.41, -3.75, 3.75, 5.41):
            block(x, s*4.935, 3.158, .12, .13, .207, OXIDE)
    block(0, 0, 3.77, 12, .266, .124, '70998d', .023)
    for x, z in ((-5.18, 3.98), (-3.69, 4.55), (3.07, 3.45), (5.31, 4.22), (-.72, -4.16)):
        for j in range(3):
            a = x+j*.089
            patch([(a, z), (a+.11, z+.24), (a+.076, z-.13), (a+.022, z-rng.uniform(.32, .88))],
                  rng.choice(('927156', '987256', '829381')), lambda t: 3.738-.1*abs(t))
    # Roof mounted ventilation skid, belt cover, two capped extractors and insulated service pipes.
    block(-3.21, -2.14, 3.61, 3.39, 1.8, .38, STEEL)
    block(-3.21, -2.14, 3.994, 3.22, 1.64, .53, 'a5a99b', .04)
    for x in (-3.84, -2.53):
        for base, r, color in ((4.24, .578, '727f7c'), (4.27, .515, INK)):
            tube((x, -2.14, base), (x, -2.14, base+.038), r, color, n=16)
        for j in range(5):
            a = tau*j/5
            tile(x+.23*cos(a), -2.14+.23*sin(a), .38, .16, '7b8f8b', 4.31, a+.43)
        tube((x, -2.14, 4.31), (x, -2.14, 4.357), .146, JADE, n=12)
        for j in range(-3, 4):
            block(x, -2.14+j*.138, 4.37, 1.13-.046*j*j, .023, .024, STEEL)
    for j in range(4):
        block(-3.31, -1.308, 3.88+.082*j, 2.41, .04, .04, STEEL)
    for j in range(2):
        z = -2.96+j*.28
        tube((-1.68, z, 3.76), (.81, z, 3.76), .073, OXIDE if j else EDGE)
        tube((.81, z, 3.8), (.81, z, 3.39), .085, STEEL)
    for x, z in ((4.31, -2.84), (4.31, 1.27)):
        tube((x, z, 3.37), (x, z, 3.91), .276, STEEL, .18, 12)
        tube((x, z, 3.86), (x, z, 4.04), .35, 'a8bab0', .119, 12)
    # A custom pulse in an open circular surround, aligned with the south slope.
    for i in range(24):
        if i % 12 in (0, 11):
            continue
        a, b = i*pi/12, (i+1)*pi/12
        patch([(r*cos(t), 2.45+r*sin(t)) for r, t in ((1.43, a), (1.6, a), (1.6, b), (1.43, b))],
              'e8d3a5', lambda z: 3.786-.1*z)
    pulse = [(-1.9, 2.51), (-.84, 2.51), (-.52, 2.07), (-.21, 3.31), (.19, 1.43),
             (.55, 2.81), (.8, 2.51), (1.9, 2.51)]
    for a, b in zip(pulse, pulse[1:]):
        stripe(a, b, .187, 'fff2cb', lambda z: 3.789-.1*z)
    # Both canopies are cantilevered clear of the routes below. The long one hides the rear sill.
    for s, w, run in ((1, 4, 2), (-1, 12, 2.5)):
        out = s*(5+run)
        press([(-w/2, s*5, 2.9), (-w/2, s*5, 2.788), (-w/2, out, 2.45), (-w/2, out, 2.562)],
              (w, 0, 0), '448a82' if s > 0 else '778887')
        for i in range(2*w):
            x = -w/2+i*.5+.25
            tube((x, s*5.01, 2.91), (x, out-s*.04, 2.573), .026, MINT if s > 0 else SLATE, n=6)
        block(0, out-s*.063, 2.47, w, .125, .24, TEAL if s > 0 else STEEL)
        block(0, out-s*.046, 2.51, w, .092, .061, GOLD if s > 0 else EDGE)
        for j in (-1, 1):
            x = j*(w/2-.135)
            tube((x, s*4.94, 3.13), (x, out-s*.22, 2.57), .036, STEEL)
            block(x, out-s*.22, 2.56, .144, .18, .109, OXIDE)


def seating():
    block(-1.95, 4.475, .34, 2.4, .155, .126, INK)
    for x in (-2.89, -1.01):
        block(x, 4.475, .184, .086, .084, .368, EDGE)
        block(x, 4.475, .039, .111, .598, .078, STEEL)
    for i, paint in enumerate(('ad7b4d', 'b7895d', 'bb8952', 'c39a61')):
        x = -3.126+i*.60
        press([(x, z, h) for z, h in ((4.15, .421), (4.55, .405), (4.684, .485), (4.8, .91),
                                       (4.735, .91), (4.611, .528), (4.521, .475), (4.15, .498))], (.548, 0, 0), paint)
        for j in range(3):
            block(x+.274, 4.687+j*.02, .626+j*.073, .382, .042, .024, '7c563c')
    # Pullover across the end seat, one sleeve left hanging.
    block(-2.83, 4.376, .535, .418, .347, .104, '485761', .048, rot=(0, 0, .12))
    block(-2.71, 4.232, .42, .119, .105, .298, GLASS, .029)


def cabinet():
    block(3.1, -2.645, 1.55, 5.4, .61, 1.1, STEEL)
    block(3.1, -2.711, .5, 5.4, .478, 1, STEEL)
    block(3.1, -2.625, 2.112, 5.4, .65, .084, BONE)
    for j in range(5):
        x = .94+j*1.08
        block(x, -2.402, .981, 1.044, .184, .092, 'ba8c5b')
        for k in range(3):
            h = .25+.271*k
            ajar = j == 1 and k == 2
            z = -2.345 if ajar else -2.453
            if ajar:
                block(x, -2.425, h, 1, .154, .19, '845a3c')
            block(x, z, h, 1.034, .074, .251, '8eafa5')
            block(x, z+.035, h+.044, .261, .02, .047, INK)
        if j in (0, 3):
            block(x, -2.338, 1.517, 1, .022, .973, INK)
            for k in range(3):
                h = 1.078+.311*k
                block(x, -2.324, h, 1.015, .048, .038, EDGE)
                for m in range(4 if k else 2):
                    t = rng.uniform(.13, .243)
                    block(x-.351+m*.219, -2.316, h+t/2+.017, .193, .03, t, rng.choice((CREAM, 'd0af78', MINT, 'b86646')))
        else:
            for s in (-1, 1):
                block(x+s*.26, -2.327, 1.53, .481, .038, .961, EDGE)
                block(x+s*.26, -2.312, 1.56, .395, .022, .81, '49636b')
                block(x+s*.26, -2.307, 1.57, .409, .014, .032, '6b8787')
    for x, z, w, h in ((1.15, -2.61, .66, .287), (1.81, -2.68, .5, .213), (4.75, -2.64, .8, .333)):
        block(x, z, 2.154+h/2, w, .418, h, 'b68c5e', .012)
        block(x, z, 2.158+h/2, .092, .426, h+.006, CREAM)


def bed():
    x = 4.35
    block(x, -1.1, .49, 1.092, 2.2, .106, STEEL, .031)
    block(x, -1.1, .617, .969, 2.06, .166, 'e4e1c6', .066)
    block(x, -1.862, .729, .681, .397, .098, 'fff2d0', .044)
    for s in (-1, 1):
        u = x+s*.504
        for z in (-2.078, -.122):
            tube((u, z, .109), (u, z, .86), .031, EDGE)
            tube((u-.038, z, .094), (u+.038, z, .094), .094, INK, n=12)
        block(x, -1.1+s*1.061, .728, 1.1, .078, .273, '8cb2a7', .023)
        tube((u, -2.078, .834), (u, -.122, .834), .026, EDGE)
    block(x, -.419, .737, .96, .439, .081, JADE, .033)
    for z in (-.562, -.284):
        block(x, z, .776, .911, .045, .012, MINT)
    lantern(4.816, -1.793, .852)


def van():
    # Front faces west. Wheel arches cut into both lower sills; drawn-in cab roof and raked glass.
    z = 8.175
    paint, trim = 'b1ad8c', 'ac623d'
    block(4, z, .467, 3.82, 1.63, .332, INK, .061)
    profile = [(2.09, .34), (2.09, .822), (2.195, .981), (2.65, 1.128), (3.202, 1.937),
               (3.38, 2.01), (5.728, 2.01), (5.929, 1.935), (5.929, .34),
               (5.632, .34), (5.556, .56), (5.362, .714), (5.057, .714), (4.863, .56), (4.787, .34),
               (3.214, .34), (3.12, .563), (2.914, .714), (2.631, .714), (2.414, .553), (2.327, .34)]
    press([(x, z-.895, h) for x, h in profile], (0, 1.79, 0), paint)
    press([(x, z-.838, h) for x, h in ((2.654, 1.167), (3.162, 1.911), (3.228, 1.9), (2.756, 1.14))],
          (0, 1.676, 0), GLASS)
    for s in (-1, 1):
        tube((2.68, z+s*.62, 1.215), (2.752, z+s*.065, 1.322), .019, INK, n=6)
    block(4.57, z, 2.013, 2.63, 1.806, .092, 'd1c6a4', .043)
    block(2.153, z, .42, .306, 1.844, .23, STEEL, .036)
    block(5.88, z, .42, .24, 1.83, .211, STEEL, .034)
    block(2.092, z, .712, .026, .991, .321, INK)
    for j in (-1, 0, 1):
        block(2.076, z, .716+j*.072, .016, .9, .021, EDGE)
    for j in range(-2, 3):
        block(4.54, z+j*.311, 2.07, 1.99, .068, .035, 'ada88e')
    for s in (-1, 1):
        for x in (2.772, 5.21):
            for a, b, r, c in ((.761, .925, .336, '222c32'), (.925, .939, .205, SLATE), (.939, .949, .09, INK)):
                tube((x, z+s*a, .336), (x, z+s*b, .336), r, c, n=16)
        for a, b, h, w, color in ((2.136, .689, .762, .321, CREAM), (2.134, .787, .645, .132, GOLD),
                                    (5.895, .811, .796, .178, 'ac442f')):
            block(a, z+s*b, h, .133, w, .145, color)
        block(5.938, z+s*.38, 1.397, .044, .706, .62, GLASS)
        block(5.956, z+s*.07, .957, .04, .091, .057, INK)
        v = z+s*.903
        block(4, v, .883, 3.81, .027, .196, trim)
        block(4, v, 1.036, 3.76, .024, .056, 'e9c488')
        press([(x, v, h) for x, h in ((2.78, 1.158), (3.248, 1.875), (3.8, 1.875), (3.8, 1.158))],
              (0, s*.01, 0), GLASS)
        block(4.861, v, 1.516, 1.844, .019, .698, '8e927d')
        block(4.861, v+s*.008, 1.517, 1.739, .019, .584, paint)
        for u in (3.871, 5.50):
            block(u, v+s*.012, 1.336, .021, .018, 1.176, SLATE)
        for u in (3.65, 4.09):
            block(u, v+s*.023, 1.112, .185, .028, .05, INK)
        block(2.941, z+s*.957, 1.269, .134, .136, .204, STEEL, .026)
        tube((2.952, v, 1.168), (3.121, v, 1.373), .031, INK)


policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
assert policy['sample'] and policy['reviewOnly'] and not policy['externalGeneration'] and not policy['batch']
assert (ROOT/'art/prompts/c1-clinic.md').is_file() and (ROOT/'art/bible'/policy['brief']).is_file()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = 'METRIC'
for builder in (floor, street, roof, cabinet, bed, van):
    with part(builder.__name__):
        builder()
with part('bench'):
    seating()
envelope()
doors()
bpy.context.view_layer.update()
out = ROOT/'art/review/chapter/clinic.glb'
out.parent.mkdir(exist_ok=True)
result = bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True,
    export_cameras=False, export_lights=False, export_animations=False, export_vertex_color='ACTIVE',
    export_texcoords=False, export_materials='EXPORT', export_attributes=False, export_normals=True)
assert 'FINISHED' in result
print('C1 clinic', bpy.app.version_string, out.stat().st_size, 'bytes', len(bpy.context.scene.objects), 'nodes',
      sum(len(p.vertices)-2 for o in bpy.context.scene.objects for p in o.data.polygons), 'triangles')
