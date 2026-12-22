"""Encode the uncut WebGL first-trip frame sequence captured with YARD_RECORD=1."""
import json
from pathlib import Path
import bpy

root = Path(__file__).resolve().parents[2]
path = root/'art/source/checks'
count = json.loads((path/'frames.json').read_text())['frames']
assert count >= 120
frames = [path/f'trip-{i:03d}.jpg' for i in range(count)]
assert all(f.is_file() for f in frames)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = 960, 540, 100
r.fps = 12
scene.view_settings.view_transform = 'Standard'
editor = scene.sequence_editor_create()
strip = editor.strips.new_image('Salt Bay / first delivery',str(frames[0]),1,1)
for f in frames[1:]:
    strip.elements.append(f.name)
strip.frame_final_duration = count
scene.frame_start, scene.frame_end = 1,count
r.use_sequencer = True
r.image_settings.media_type = 'VIDEO'
r.image_settings.file_format = 'FFMPEG'
r.ffmpeg.format = 'MPEG4'
r.ffmpeg.codec = 'H264'
r.ffmpeg.constant_rate_factor = 'HIGH'
r.ffmpeg.audio_codec = 'NONE'
r.filepath = str(root/'art/review/yard/first-trip.mp4')
r.use_file_extension = False
bpy.ops.render.render(animation=True)
output = Path(r.filepath)
assert output.is_file() and output.stat().st_size > 40000
print('YARD FILM',count,output,output.stat().st_size)
