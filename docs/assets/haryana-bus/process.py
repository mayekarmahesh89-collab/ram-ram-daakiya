import bpy, os, math
from mathutils import Vector
BASE="/home/hatch/workspace/goals/ram-ram-daakiya-feel-pass/hidden_files/haryana-bus"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(BASE,"bus.glb"))
o=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]
# replace diffuse with Haryana rusty, shrink other maps
for img in list(bpy.data.images):
    if img.size[0]==0: continue
    if 'diffuse' in img.name.lower():
        img.filepath=os.path.join(BASE,"tex_haryana_rusty.jpg"); img.reload(); img.pack()
    else:
        img.scale(512,512); img.pack()
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':
                n.inputs['Roughness'].default_value=0.92
                if 'Metallic' in n.inputs: n.inputs['Metallic'].default_value=0.0
def bbox(x):
    bb=[x.matrix_world@Vector(c) for c in x.bound_box]
    mn=[min(v[i] for v in bb) for i in range(3)]; mx=[max(v[i] for v in bb) for i in range(3)]
    return mn,mx,[(mn[i]+mx[i])/2 for i in range(3)]
def separate_loose():
    for x in list(bpy.context.scene.objects):
        if x.type!='MESH': continue
        bpy.ops.object.select_all(action='DESELECT'); x.select_set(True); bpy.context.view_layer.objects.active=x
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
# cut wheel circles: centers y=-0.522(front)/+0.432(rear), z=-0.511, r=0.175, |x|>0.24
bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
import bmesh
bm=bmesh.from_edit_mesh(o.data)
for f in bm.faces:
    c=f.calc_center_median(); w=o.matrix_world@c
    inw=False
    for cy in (-0.522,0.432):
        if abs(w.x)>0.24 and (w.y-cy)**2+(w.z+0.511)**2<0.175**2: inw=True
    f.select=inw
bmesh.update_edit_mesh(o.data); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
separate_loose()
wheels=[]; body=[]
for x in list(bpy.context.scene.objects):
    if x.type!='MESH': continue
    mn,mx,c=bbox(x)
    near=min(abs(c[1]+0.522),abs(c[1]-0.432))<0.20 and c[2]<-0.32 and abs(c[0])>0.24
    (wheels if near and len(x.data.vertices)>25 else body).append(x)
print("wheel parts",len(wheels),"body parts",len(body))
def join(objs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for x in objs: x.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join(); objs[0].name=name; return objs[0]
quads={}
for x in wheels:
    mn,mx,c=bbox(x); q=('F' if c[1]<0 else 'R')+('L' if c[0]<0 else 'R'); quads.setdefault(q,[]).append(x)
print("quads",{k:len(v) for k,v in quads.items()})
wheel_objs=[]
for q,parts in quads.items():
    w=join(parts,"wheel_"+q) if len(parts)>1 else parts[0]; w.name="wheel_"+q; wheel_objs.append(w)
body_obj=join(body,"body") if len(body)>1 else body[0]; body_obj.name="body"
# piecewise length stretch: inner slope 4.5 (|y|<0.30), outer 2.8, overall 1.45 -> length ~9.1m
def ymap(y):
    a=0.30; s=1 if y>=0 else -1; ay=abs(y)
    v=ay*4.5 if ay<a else a*4.5+(ay-a)*2.8
    return s*v*1.45
SX,SZ,ZOFF=2.48,2.33,1.55
# body: flip x,y (front -Y -> +Y, nose -Z in GLB per game contract)
mw=body_obj.matrix_world.copy()
for v in body_obj.data.vertices:
    w=mw@v.co
    v.co=Vector((-w.x*SX,-ymap(w.y),w.z*SZ+ZOFF))
body_obj.matrix_world.identity()
for w in wheel_objs:
    mn,mx,c=bbox(w)
    for v in w.data.vertices:
        p=w.matrix_world@v.co
        v.co=Vector(((p.x-c[0])*1.25,(p.y-c[1])*2.72,(p.z-c[2])*2.72))
    w.matrix_world.identity()
    # after flip: x sign swaps, y sign swaps; front stays front
    w.location=Vector((-1.03 if c[0]>0 else 1.03,-ymap(c[1]),0.50))
    w.name="tmp_"+w.name[-2]+('R' if w.name[-1]=='L' else 'L')
for w in wheel_objs: w.name="wheel_"+w.name[-2:]
for x in bpy.context.scene.objects:
    if x.type=='MESH':
        mn,mx,c=bbox(x); print("FINAL",x.name,[round(mx[i]-mn[i],2) for i in range(3)],[round(v,2) for v in c])
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(BASE,"haryana-roadways-bus-rusty.glb"),export_format='GLB',export_apply=True,export_image_format='JPEG',export_jpeg_quality=85)
# renders
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=16; sc.cycles.use_denoising=False
sc.render.resolution_x=800; sc.render.resolution_y=560
bpy.ops.mesh.primitive_plane_add(size=40,location=(0,0,0))
g=bpy.context.object; mat=bpy.data.materials.new("ground"); mat.use_nodes=True
mat.node_tree.nodes["Principled BSDF"].inputs[0].default_value=(0.45,0.36,0.24,1)
mat.node_tree.nodes["Principled BSDF"].inputs['Roughness'].default_value=1
g.data.materials.append(mat)
bpy.ops.object.light_add(type='SUN',location=(6,4,9)); bpy.context.object.data.energy=4
bpy.context.object.rotation_euler=(math.radians(50),0,math.radians(35))
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True
w.node_tree.nodes["Background"].inputs[0].default_value=(0.75,0.72,0.65,1)
w.node_tree.nodes["Background"].inputs[1].default_value=0.7
bpy.ops.object.camera_add(); cam=bpy.context.object; sc.camera=cam; cam.data.lens=42
views={"front34":(7.5,9.5,3.4),"side":(13.5,0,1.8),"rear34":(-7.5,-9.5,3.4),"front":(0,13,2.0),"side2":(-13.5,0,1.8)}
for vn,loc in views.items():
    cam.location=loc
    d=Vector((0,0,1.4))-Vector(loc); cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(BASE,f"haryana-{vn}.png"); bpy.ops.render.render(write_still=True)
print("DONE")
