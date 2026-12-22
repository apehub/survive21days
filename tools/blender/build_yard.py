"""blender -b --factory-startup --python-exit-code 1 -P tools/blender/build_yard.py [-- worker depot ...]"""
import sys
import json
from pathlib import Path
import importlib
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from yardkit import part

ROOT = HERE.parents[1]
OUT = ROOT/'art/review/yard'
policy = json.loads((ROOT/'art/bible/control.json').read_text(encoding='utf-8'))['local3D']
assert policy['sample'] and policy['reviewOnly'] and not policy['externalGeneration']
assert (ROOT/'art/bible'/policy['brief']).is_file()
assets = {'worker':'fitter','depot':'depot','barrier':'depot','alder':'grove','stump':'grove','verge':'grove','stone':'grove'}
requested = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else list(assets)
assert requested and all(name in assets for name in requested)
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
record = {'id':'yard-a-v001','status':'review-only','blender':bpy.app.version_string,'brief':'../../prompts/yard-3d.md','source':'../../../tools/blender/build_yard.py','assets':{}}
for name in requested:
    builder = getattr(importlib.import_module(assets[name]),name)
    with part(name) as root:
        builder()
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    objects = [root] + list(root.children_recursive)
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = root
    pts = [ob.matrix_world @ Vector(v) for ob in objects for v in ob.bound_box]
    size = [round(max(v[i] for v in pts)-min(v[i] for v in pts),4) for i in (0,2,1)]
    bottom = min(v.z for v in pts)
    assert abs(bottom)<.16 and min(size)>.01, (name,bottom,size)
    tris = sum(len(f.vertices)-2 for ob in objects for f in ob.data.polygons)
    res = bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')), export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_cameras=False, export_lights=False, export_vertex_color='ACTIVE', export_attributes=False, export_materials='EXPORT',export_texcoords=False, export_normals=True)
    assert 'FINISHED' in res
    item = {'sizeXYZ':size, 'floor':round(bottom,4), 'triangles':tris, 'nodes':sorted(ob.name for ob in objects)}
    record['assets'][name] = item
    print('YARD', name, item)
    root.location.x = {'worker':0,'depot':-3.3,'alder':2.6,'stump':4.8,'barrier':6.5,'verge':7.9,'stone':8.8}[name]
if set(requested)==set(assets):
    (OUT/'review.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    source = ROOT/'art/source'
    source.mkdir(exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(source/'yard-a.blend'), compress=True)
