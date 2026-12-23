import bpy, sys, os, math, random
from mathutils import Vector
BASE="/home/hatch/workspace/goals/ram-ram-daakiya-feel-pass/hidden_files/mint-truck-rusty"
def clean_import(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    o=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]
    bpy.context.view_layer.objects.active=o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.object.mode_set(mode='OBJECT')
    return o
def separate_loose():
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH': continue
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
def bbox(o):
    bb=[o.matrix_world@Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in bb) for i in range(3)]; mx=[max(v[i] for v in bb) for i in range(3)]
    return mn,mx,[(mn[i]+mx[i])/2 for i in range(3)]
def weather_images(strength):
    # save diffuse, process with PIL, reload; downscale others
    from PIL import Image, ImageEnhance, ImageFilter, ImageChops
    import numpy as np
    for img in list(bpy.data.images):
        if img.size[0]==0: continue
        p=os.path.join(BASE,"tex_"+img.name+".png"); img.filepath_raw=p; img.file_format='PNG'; img.save()
        im=Image.open(p).convert('RGB')
        if 'diffuse' in img.name.lower() or 'base' in img.name.lower() or img.name=='diffuse':
            im=im.resize((512,512))
            gray=ImageEnhance.Color(im).enhance(1-0.55*strength)
            im=ImageEnhance.Brightness(gray).enhance(1-0.18*strength)
            im=ImageEnhance.Contrast(im).enhance(0.92)
            a=np.asarray(im).astype(np.float32)
            rng=np.random.default_rng(7)
            # fractal blotches
            noise=np.zeros((512,512),np.float32)
            for s,amp in [(8,1),(16,.7),(32,.5),(64,.35),(128,.25)]:
                n=rng.random((s,s)).astype(np.float32)
                n=np.asarray(Image.fromarray((n*255).astype('uint8')).resize((512,512),Image.BICUBIC)).astype(np.float32)/255
                noise+=n*amp
            noise/=noise.max()
            rust=np.clip((noise-0.52)*3.2,0,1)**1.5*strength
            dust=np.clip((0.45-noise)*2.5,0,1)*0.35*strength
            rust_col=np.array([96,52,28],np.float32); dust_col=np.array([176,150,112],np.float32)
            a=a*(1-rust[...,None]*0.75)+rust_col*(rust[...,None]*0.75)
            a=a*(1-dust[...,None])+dust_col*dust[...,None]
            # speckle pits
            sp=rng.random((512,512)); a[sp>0.997]*=0.45; a[sp<0.002]=a[sp<0.002]*0.5+dust_col*0.5
            im=Image.fromarray(np.clip(a,0,255).astype('uint8'))
        else:
            im=im.resize((128,128))
        im.save(p)
        img.filepath=p; img.reload(); img.pack()
    for m in bpy.data.materials:
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type=='BSDF_PRINCIPLED':
                    n.inputs['Roughness'].default_value=0.92
                    if 'Metallic' in n.inputs: n.inputs['Metallic'].default_value=0.0
def transform(objs,sx,sy,sz,zoff,flip=True):
    for o in objs:
        # bake world into mesh, rotate 180 about Z (front -Y -> +Y), scale, offset
        mw=o.matrix_world.copy()
        for v in o.data.vertices:
            w=mw@v.co
            if flip: w.x,w.y=-w.x,-w.y
            v.co=Vector((w.x*sx,w.y*sy,w.z*sz+zoff))
        o.matrix_world.identity()
def set_origin_center(o):
    mn,mx,c=bbox(o); o.data.transform(__import__('mathutils').Matrix.Translation(Vector((-c[0],-c[1],-c[2])))); o.location=c
    return c
def join(objs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join(); objs[0].name=name; return objs[0]
def render(tag):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=12; sc.cycles.use_denoising=False
    sc.render.resolution_x=640; sc.render.resolution_y=480
    # ground + sun + world
    bpy.ops.mesh.primitive_plane_add(size=30,location=(0,0,-0.44))
    g=bpy.context.object; mat=bpy.data.materials.new("ground"); mat.use_nodes=True
    mat.node_tree.nodes["Principled BSDF"].inputs[0].default_value=(0.45,0.36,0.24,1); mat.node_tree.nodes["Principled BSDF"].inputs['Roughness'].default_value=1
    g.data.materials.append(mat)
    bpy.ops.object.light_add(type='SUN',location=(5,-4,8)); bpy.context.object.data.energy=4; bpy.context.object.rotation_euler=(math.radians(50),0,math.radians(35))
    w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(0.75,0.72,0.65,1); w.node_tree.nodes["Background"].inputs[1].default_value=0.7
    bpy.ops.object.camera_add(); cam=bpy.context.object; sc.camera=cam; cam.data.lens=45
    views={"front34":(6,7,3.2),"side":(8.5,0,1.2),"rear34":(-6,-7,3.2),"front":(0,9,1.6)}
    for vn,loc in views.items():
        cam.location=loc
        d=Vector((0,0,0.7))-Vector(loc); cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=os.path.join(BASE,f"{tag}-{vn}.png"); bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(g,do_unlink=True)

# ---- TRUCK ----
o=clean_import(os.path.join(BASE,"truck.glb"))
# cut wheel circles: centers y=-0.55/+0.60 z=-0.60 r=0.27, |x|>0.32
bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
import bmesh
bm=bmesh.from_edit_mesh(o.data)
for f in bm.faces:
    c=f.calc_center_median(); w=o.matrix_world@c
    inw=False
    for cy in (-0.55,0.60):
        if abs(w.x)>0.32 and (w.y-cy)**2+(w.z+0.60)**2<0.27**2: inw=True
    f.select=inw
bmesh.update_edit_mesh(o.data); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
separate_loose()
wheels=[]; body=[]
for x in list(bpy.context.scene.objects):
    if x.type!='MESH': continue
    mn,mx,c=bbox(x); size=[mx[i]-mn[i] for i in range(3)]
    # wheel fragment: low, side, near a wheel centre, sizeable
    near=min(abs(c[1]+0.55),abs(c[1]-0.60))<0.22 and c[2]<-0.35 and abs(c[0])>0.3
    print("PART",x.name,len(x.data.vertices),[round(s,2) for s in size],[round(v,2) for v in c],"wheel?" ,near)
    (wheels if near and len(x.data.vertices)>60 else body).append(x)
print("wheel parts",len(wheels),"body parts",len(body))
# group wheel fragments by quadrant, join each
quads={}
for x in wheels:
    mn,mx,c=bbox(x); q=('F' if c[1]<0 else 'R')+('L' if c[0]<0 else 'R'); quads.setdefault(q,[]).append(x)
print("quads",{k:len(v) for k,v in quads.items()})
wheel_objs=[]
for q,parts in quads.items():
    w=join(parts,"wheel_"+q) if len(parts)>1 else parts[0]; w.name="wheel_"+q; wheel_objs.append(w)
body_obj=join(body,"body") if len(body)>1 else body[0]; body_obj.name="body"
weather_images(0.55)
transform([body_obj],2.0,2.93,1.75,1.05)
for w in wheel_objs:
    mn,mx,c=bbox(w)
    # scale wheel verts about its centre uniformly, place at transformed centre
    for v in w.data.vertices:
        p=w.matrix_world@v.co
        v.co=Vector(((p.x-c[0])*2.0, (p.y-c[1])*1.9, (p.z-c[2])*1.9))
    w.matrix_world.identity(); w.location=Vector((-c[0]*2.0,-c[1]*2.93,c[2]*1.75+1.03))
    # fix names after flip: F stays F (front now +Y), L/R swap
    w.name="tmp_"+w.name[-2]+('R' if w.name[-1]=='L' else 'L')
for w in wheel_objs: w.name="wheel_"+w.name[-2:]
for x in bpy.context.scene.objects: print("FINAL",x.name)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(BASE,"truck-rusty.glb"),export_format='GLB',export_apply=True,export_image_format='JPEG',export_jpeg_quality=82)
pass #render truck

# ---- PICKUP ----
o=clean_import(os.path.join(BASE,"pickup.glb")); separate_loose()
wheels=[];body=[]
for x in list(bpy.context.scene.objects):
    if x.type!='MESH':continue
    mn,mx,c=bbox(x); size=[mx[i]-mn[i] for i in range(3)]
    iswheel=size[1]>0.25 and size[2]>0.25 and size[0]<0.15 and c[2]<-0.15
    print("PICKUP PART",x.name,len(x.data.vertices),[round(s,2) for s in size],[round(v,2) for v in c],iswheel)
    (wheels if iswheel else body).append(x)
for w in wheels:
    mn,mx,c=bbox(w); w.name="wheel_"+('F' if c[1]<0 else 'R')+('L' if c[0]<0 else 'R')
body_obj=join(body,"body") if len(body)>1 else body[0]; body_obj.name="body"
weather_images(0.22)
transform([body_obj],2.45,2.45,2.45,0.627)
for w in wheels:
    mn,mx,c=bbox(w)
    for v in w.data.vertices:
        p=w.matrix_world@v.co; v.co=Vector(((p.x-c[0])*2.45,(p.y-c[1])*2.45,(p.z-c[2])*2.45))
    w.matrix_world.identity(); w.location=Vector((-c[0]*2.45,-c[1]*2.45,c[2]*2.45+0.627))
    w.name="tmp_"+w.name[-2]+('R' if w.name[-1]=='L' else 'L')
for w in wheels: w.name="wheel_"+w.name[-2:]
for x in bpy.context.scene.objects: print("FINAL P",x.name)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(BASE,"pickup-rusty.glb"),export_format='GLB',export_apply=True,export_image_format='JPEG',export_jpeg_quality=82)
pass #render pickup
print("DONE")
