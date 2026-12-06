# Tischglobus-Halterung der geo-quiz-App (Hauptmenü), ersetzt seit 1.7.0 die frühere SVG-Halterung.
# Ausführen in Blender 5.3 (Scripting-Fenster oder Blender-MCP): baut Szene, Materialien, Licht und Kamera auf.
# Danach mit set_theme('hell'/'dunkel') umschalten und rendern (Cycles, 1800×2100, transparenter Hintergrund);
# die PNGs werden auf 1200×1400 als docs/staender-hell.webp / docs/staender-dunkel.webp gespeichert.
# Endgültige Abstimmung (6.12.2026): hell = Messing auf mattem Palisander (Poly-Haven-Textur rosewood_veneer1,
# CC0, Diffuse ×0,3, Rauheit 0,55–0,85), Meridian-Fase 0,011, Frontlicht 350 W, Welt-Stärke 0,35, Ansicht „Standard“.
# Einheiten: SVG-Einheit * 0.01 (Globusradius 100 -> 1.0). SVG (x, y) -> Blender (x, 0, -y).
# Kamera orthografisch von vorn, Bildausschnitt = SVG-viewBox (-150 -150 300 350).
import bpy, bmesh, math
from mathutils import Vector, Matrix

S = 0.01
TILT = 23.4
RM, A0, A1 = 107, -9, 189
rad = math.radians

def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)

clear()
scene = bpy.context.scene
col = scene.collection

def link(name, data):
    o = bpy.data.objects.new(name, data)
    col.objects.link(o)
    return o

def smooth(me):
    for p in me.polygons:
        p.use_smooth = True

# ---------- Materialien (je Thema eigene Sätze, Objekte bekommen Slots per Rolle) ----------
def principled(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']

def metal(name, color, rough, aniso=0.0):
    m, n, l, b = principled(name)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = 1.0
    b.inputs['Roughness'].default_value = rough
    # feine Schleifspuren: Rauheit leicht variieren
    nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 180; nz.inputs['Detail'].default_value = 6
    mp = n.new('ShaderNodeMapRange'); mp.inputs['To Min'].default_value = rough * 0.75; mp.inputs['To Max'].default_value = rough * 1.3
    l.new(nz.outputs['Fac'], mp.inputs['Value']); l.new(mp.outputs['Result'], b.inputs['Roughness'])
    return m

def wood(name, light, dark, coat):
    m, n, l, b = principled(name)
    tc = n.new('ShaderNodeTexCoord')
    mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 6)
    wv = n.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.inputs['Scale'].default_value = 2.2
    wv.inputs['Distortion'].default_value = 6; wv.inputs['Detail'].default_value = 4; wv.inputs['Detail Scale'].default_value = 1.5
    nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 40; nz.inputs['Detail'].default_value = 8
    mx = n.new('ShaderNodeMix'); mx.data_type = 'FLOAT'
    l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], wv.inputs['Vector']); l.new(mp.outputs['Vector'], nz.inputs['Vector'])
    l.new(wv.outputs['Fac'], mx.inputs['A']); l.new(nz.outputs['Fac'], mx.inputs['B']); mx.inputs['Factor'].default_value = 0.25
    cr = n.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].color = (*dark, 1); cr.color_ramp.elements[1].color = (*light, 1)
    cr.color_ramp.elements[0].position = 0.25; cr.color_ramp.elements[1].position = 0.8
    l.new(mx.outputs['Result'], cr.inputs['Fac']); l.new(cr.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.4
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.08
    return m

def lacquer(name, color):
    m, n, l, b = principled(name)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = 0.3
    b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.04
    return m

def flat(name, color, rough=0.6, metallic=0.0):
    m, n, l, b = principled(name)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metallic
    return m

MATS = {
    'hell': {'metal': metal('Messing', (0.80, 0.55, 0.22), 0.22),
             'foot': wood('Holz Nuss', (0.36, 0.19, 0.08), (0.13, 0.06, 0.025), 0.6),
             'mark': flat('Gravur Messing', (0.06, 0.035, 0.01), 0.5, 0.6)},
    'dunkel': {'metal': metal('Stahl', (0.66, 0.71, 0.78), 0.18),
               'foot': lacquer('Lack Nachtblau', (0.018, 0.03, 0.065)),
               'mark': flat('Gravur Stahl', (0.02, 0.025, 0.035), 0.45, 0.5)},
}
ROLE = {}   # Objektname -> Rolle

def mat_obj(o, role):
    ROLE[o.name] = role
    o.data.materials.clear(); o.data.materials.append(MATS['hell'][role])

# ---------- Globus als Holdout (bleibt im Bild transparent, verdeckt aber Teile dahinter) ----------
hold = bpy.data.materials.new('Globus Holdout'); hold.use_nodes = True
hn = hold.node_tree.nodes; hn.remove(hn['Principled BSDF'])
ho = hn.new('ShaderNodeHoldout'); hold.node_tree.links.new(ho.outputs[0], hn['Material Output'].inputs['Surface'])
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=48, radius=1.0)
me = bpy.data.meshes.new('Globus'); bm.to_mesh(me); bm.free(); smooth(me)
globe = link('Globus (Platzhalter)', me); globe.data.materials.append(hold)
globe.visible_shadow = False

# ---------- Kipprahmen: Meridian, Achse, Muttern um 23,4° geneigt ----------
tilt = bpy.data.objects.new('Achse geneigt', None); col.objects.link(tilt)
tilt.rotation_euler = (0, rad(TILT), 0)

def ring(name, r_in, r_out, depth, a0, a1, seg=220):
    bm = bmesh.new(); rows = []
    for i in range(seg + 1):
        a = rad(a0 + (a1 - a0) * i / seg)
        sx, cz = math.sin(a), math.cos(a)
        rows.append([bm.verts.new((r * sx * S, y * S, r * cz * S)) for r, y in
                     ((r_out, -depth / 2), (r_out, depth / 2), (r_in, depth / 2), (r_in, -depth / 2))])
    for i in range(seg):
        a, b = rows[i], rows[i + 1]
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(name, me); o.parent = tilt
    bv = o.modifiers.new('Kante', 'BEVEL'); bv.width = 0.006; bv.segments = 3; bv.limit_method = 'ANGLE'
    o.modifiers.new('Glatt', 'WEIGHTED_NORMAL')
    smooth(me)
    return o

mer = ring('Meridian', RM - 3.5, RM + 3.5, 3.0, A0, A1); mat_obj(mer, 'metal')

# Gradteilung: feine eingelassene Striche auf der Vorderseite
bm = bmesh.new()
for a in range(0, 181, 5):
    L = 3.6 if a % 30 == 0 else 2.4 if a % 10 == 0 else 1.4
    w = 0.55 if a % 30 == 0 else 0.4
    ar = rad(a); d = Vector((math.sin(ar), 0, math.cos(ar))); t = Vector((math.cos(ar), 0, -math.sin(ar)))
    r0 = RM - 3.4
    c = d * (r0 + L / 2) * S + Vector((0, -1.55 * S, 0))
    hl, hw, hd = L / 2 * S, w / 2 * S, 0.08 * S
    vs = [bm.verts.new(c + d * sx * hl + t * sy * hw + Vector((0, sz * hd, 0))) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        bm.faces.new([vs[i] for i in f])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('Teilung'); bm.to_mesh(me); bm.free()
ticks = link('Gradteilung', me); ticks.parent = tilt; mat_obj(ticks, 'mark')
inner = ring('Teilungslinie', RM - 3.75, RM - 3.45, 3.18, A0 + 1, A1 - 1); mat_obj(inner, 'mark')

def lathe(name, prof, seg=96, parent=None):
    """prof: Liste (Radius, SVG-y); dreht um die senkrechte Achse x=0."""
    bm = bmesh.new(); rows = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        rows.append([bm.verts.new((r * math.cos(a) * S, r * math.sin(a) * S, -y * S)) for r, y in prof])
    n = len(prof)
    for i in range(seg):
        a, b = rows[i], rows[(i + 1) % seg]
        for k in range(n - 1):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); smooth(me)
    o = link(name, me)
    if parent: o.parent = parent
    o.modifiers.new('Glatt', 'WEIGHTED_NORMAL')
    return o

# Achsstifte und Muttern an den Polen (im gekippten System: Achse = z)
for sgn in (1, -1):
    pin = lathe('Achsstift N' if sgn > 0 else 'Achsstift S',
                [(0, -114), (1.2, -114), (1.7, -113.4), (1.7, -99), (0, -99)], 32, tilt)
    pin.scale.z = sgn; mat_obj(pin, 'metal')
    nut = lathe('Mutter N' if sgn > 0 else 'Mutter S',
                [(0, -2.6), (2.2, -2.5), (4.2, -1.8), (5.0, -0.6), (5.0, 0.6), (4.6, 1.2), (0, 1.2)], 6, tilt)
    # Sechskantmutter, Achse zum Betrachter (-y)
    nut.rotation_euler = (rad(90), 0, 0); nut.location = (0, -1.6 * S, sgn * RM * S)
    nut.modifiers.new('Kante', 'BEVEL').width = 0.002
    mat_obj(nut, 'metal')
    cap = lathe('Kappe N' if sgn > 0 else 'Kappe S', [(0, -4.6), (1.0, -4.5), (1.8, -3.6), (2.0, -2.4), (0, -2.4)], 32, tilt)
    cap.rotation_euler = (rad(90), 0, 0); cap.location = nut.location; mat_obj(cap, 'metal')

# ---------- Fuß und Säule (leicht zum Betrachter gekippt, wie die Draufsicht im SVG) ----------
foot = bpy.data.objects.new('Fuß', None); col.objects.link(foot)
foot.location = (0, 0, -134 * S)
FOOT_TILT = 8.5

def footpart(name, prof, role, seg=128):
    o = lathe(name, [(r, y - 134) for r, y in prof], seg, foot)
    mat_obj(o, role); return o

footpart('Sockel', [(0, 183.2), (62, 183.2), (65.4, 182.4), (66.2, 180.6), (66.2, 178.2), (65.4, 176.8), (63.5, 176.1),
                    (56, 175.6), (53.4, 174.8), (52.6, 173.2), (52.6, 170.0), (52.0, 168.9), (50.2, 168.2),
                    (30, 167.8), (17.5, 167.6), (16.4, 167.0), (16.4, 166.4), (0, 166.4)], 'foot')
footpart('Säule', [(0, 167.0), (15.2, 167.0), (14.6, 166.0), (11.5, 164.6), (9.2, 162.8), (8.0, 161.0),
                   (8.6, 158.5), (10.2, 155.5), (10.7, 152.5), (10.2, 149.5), (8.8, 146.5), (7.4, 143.5),
                   (6.8, 141.0), (7.2, 139.0), (8.4, 137.0), (9.0, 135.2), (8.6, 134.0), (0, 134.0)], 'metal')
footpart('Ring oben', [(0, 135.6), (8.8, 135.6), (10.4, 135.2), (11.0, 134.0), (10.4, 132.6), (8.8, 132.1), (0, 132.1)], 'metal', 64)
footpart('Ring unten', [(0, 161.8), (10.5, 161.8), (12.2, 161.3), (12.8, 160.1), (12.2, 158.9), (10.5, 158.4), (0, 158.4)], 'metal', 64)
foot.rotation_euler = (rad(FOOT_TILT), 0, 0)

# Schattenfänger unter dem Sockel
bpy.ops.mesh.primitive_plane_add(size=6)
floor = bpy.context.active_object; floor.name = 'Boden (Schattenfänger)'
floor.parent = foot; floor.location = (0, 0, -(183.2 - 134) * S - 0.0005)
floor.is_shadow_catcher = True

# ---------- Tragarm: Spirale von der Säule zur Meridianmitte (Formel aus app.js) ----------
def sp(u):
    r = 134 - 23 * u; f = rad(90 - (90 - TILT) * u)
    return Vector((r * math.cos(f) * S, 0, -r * math.sin(f) * S))
cu = bpy.data.curves.new('Tragarm', 'CURVE'); cu.dimensions = '3D'
cu.bevel_depth = 3.0 * S; cu.bevel_resolution = 6; cu.use_fill_caps = True
spl = cu.splines.new('POLY'); N = 48
spl.points.add(N)
for i in range(N + 1):
    u = i / N; p = sp(u)
    # leicht nach vorn geschwungen, damit der Arm plastisch wirkt
    p.y = -math.sin(math.pi * u) * 4 * S
    spl.points[i].co = (*p, 1); spl.points[i].radius = 1.15 - 0.45 * u
arm = link('Tragarm', cu); mat_obj(arm, 'metal')
# Kugelgelenk am Meridian und Manschette an der Säule
for name, pos, r in (('Gelenk', sp(1), 5.6), ('Manschette', sp(0) + Vector((0, 0, 0.8 * S)), 4.6)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=r * S)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); smooth(me)
    o = link(name, me); o.location = pos; mat_obj(o, 'metal')

# ---------- Kamera, Licht, Welt ----------
cam = bpy.data.cameras.new('Kamera'); cam.type = 'ORTHO'; cam.ortho_scale = 3.5
camo = link('Kamera', cam); camo.location = (0, -10, -0.25); camo.rotation_euler = (rad(90), 0, 0)
scene.camera = camo

def area(name, loc, size, power, color=(1, 1, 1)):
    L = bpy.data.lights.new(name, 'AREA'); L.size = size; L.energy = power; L.color = color
    o = link(name, L); o.location = loc
    d = Vector((0, 0, -0.3)) - Vector(loc); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o
area('Hauptlicht', (-4, -5, 5), 4, 1800, (1, 0.97, 0.92))
area('Fülllicht', (5, -4, 0.5), 5, 500, (0.9, 0.95, 1))
area('Kante', (2, 5, 4), 3, 900)

world = scene.world or bpy.data.worlds.new('Welt'); scene.world = world
world.use_nodes = True; wn = world.node_tree.nodes; wl = world.node_tree.links
for n in list(wn):
    if n.type != 'OUTPUT_WORLD': wn.remove(n)
tc = wn.new('ShaderNodeTexCoord'); sx = wn.new('ShaderNodeSeparateXYZ'); cr = wn.new('ShaderNodeValToRGB'); bg = wn.new('ShaderNodeBackground')
cr.color_ramp.elements[0].position = 0.35; cr.color_ramp.elements[0].color = (0.03, 0.03, 0.035, 1)
cr.color_ramp.elements[1].position = 0.75; cr.color_ramp.elements[1].color = (0.9, 0.92, 0.95, 1)
mr = wn.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1
wl.new(tc.outputs['Generated'], sx.inputs[0]); wl.new(sx.outputs['Z'], mr.inputs['Value'])
wl.new(mr.outputs['Result'], cr.inputs['Fac']); wl.new(cr.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 0.8
wl.new(bg.outputs['Background'], wn['World Output'].inputs['Surface'])

r = scene.render
r.engine = 'CYCLES'; scene.cycles.samples = 128; scene.cycles.use_denoising = True
r.film_transparent = True
r.resolution_x, r.resolution_y, r.resolution_percentage = 1800, 2100, 100
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'

def set_theme(t):
    for name, role in ROLE.items():
        o = bpy.data.objects[name]; o.data.materials[0] = MATS[t][role]

result = {'objects': len(bpy.data.objects), 'roles': len(ROLE)}
