"""YARD-A / authored geometry in Blender world space; one vertex-paint batch per pivot."""
import math
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector
from contextlib import contextmanager
from functools import lru_cache

_stack = []
_paint = None


def material():
    global _paint
    if _paint is None:
        _paint = bpy.data.materials.new('Yard_canvas')
        _paint.use_nodes = True
        bsdf = _paint.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Roughness'].default_value = .85
        paint = _paint.node_tree.nodes.new('ShaderNodeVertexColor')
        paint.layer_name = 'Tint'
        _paint.node_tree.links.new(paint.outputs['Color'], bsdf.inputs['Base Color'])
        _paint.use_backface_culling = False
    return _paint


@lru_cache(maxsize=None)
def rgb(value):
    h = value.lstrip('#')
    assert len(h) == 6, h
    return tuple(i / 255 for i in bytes.fromhex(h)) + (1.,)


@contextmanager
def part(name, pivot=(0, 0, 0)):
    data = bpy.data.meshes.new(name + '_paint')
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    anchor = Vector(pivot)
    if _stack:
        obj.parent = _stack[-1][0]
        obj.location = anchor - _stack[-1][1]
    else:
        obj.location = anchor
    verts, faces, smooths, colors = [], [], [], []
    _stack.append((obj, anchor, verts, faces, smooths, colors))
    try:
        yield obj
    finally:
        _stack.pop()
    assert faces, name
    data.from_pydata(verts, [], faces)
    data.update()
    assert not data.validate(verbose=True), name
    data.polygons.foreach_set('use_smooth', smooths)
    tint = data.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
    tint.data.foreach_set('color_srgb', colors)
    data.color_attributes.active_color = tint
    data.materials.append(material())
    data.update()


def append(verts, faces, color, smooth):
    _, origin, points, polys, shading, tints = _stack[-1]
    index = len(points)
    points.extend(tuple(Vector(p) - origin) for p in verts)
    polys.extend(tuple(index + j for j in f) for f in faces)
    shading.extend([smooth] * len(faces))
    tints.extend(rgb(color) * len(verts))


def mesh(verts, faces, color, smooth=False):
    bm = bmesh.new()
    pts = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([pts[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    _extract(bm, color, smooth)


def _extract(bm, color, smooth, transform=None):
    bm.verts.index_update()
    pts = [transform @ p.co if transform else p.co.copy() for p in bm.verts]
    append(pts, [tuple(v.index for v in f.verts) for f in bm.faces], color, smooth)
    bm.free()


def box(center, size, color, bevel=0, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.)
    bmesh.ops.scale(bm, verts=list(bm.verts), vec=Vector(size))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size)*.47), segments=2, profile=.5, affect='EDGES')
    mat = Matrix.Translation(center) @ Euler(rot).to_matrix().to_4x4()
    _extract(bm, color, False, mat)


def ball(center, radii, color, seg=12, rings=8, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1)
    mat = Matrix.Translation(center) @ Matrix.Diagonal((*radii, 1.))
    _extract(bm, color, smooth, mat)


def rod(a, b, r, color, r2=None, n=10, smooth=False):
    a, b = Vector(a), Vector(b)
    axis = b-a
    assert axis.length > 1e-6, (a, b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=axis.length)
    mat = Matrix.Translation((a+b)*.5) @ axis.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    _extract(bm, color, smooth, mat)


def ring(center, major, minor, color, rot=(0, 0, 0), n=16):
    mat = Matrix.Translation(center) @ Euler(rot).to_matrix().to_4x4()
    verts, faces = [], []
    for i in range(n):
        a = math.tau * i/n
        for j in range(6):
            b = math.tau * j/6
            d = major + minor*math.cos(b)
            verts.append(mat @ Vector((d*math.cos(a), d*math.sin(a), minor*math.sin(b))))
            k, l = i*6, ((i+1)%n)*6
            h = (j+1)%6
            faces.append((k+j, l+j, l+h, k+h))
    append(verts, faces, color, True)


def loft(levels, color, n=18, smooth=True):
    # Elliptical cross sections (z, x_radius, y_radius, x_center, y_center).
    pts, faces = [], []
    for i, (z, rx, ry, x, y) in enumerate(levels):
        for j in range(n):
            a = math.tau*j/n
            pts.append((x + rx*math.cos(a), y + ry*math.sin(a), z))
            if i:
                u, v = (i-1)*n+j, (i-1)*n+(j+1)%n
                faces.append((u, v, v+n, u+n))
    faces.extend([tuple(reversed(range(n))), tuple(range(len(pts)-n, len(pts)))])
    append(pts, faces, color, smooth)
