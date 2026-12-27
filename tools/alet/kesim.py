# NASA'nın kendi 3B modellerinden (NASA 3D Resources, kamu malı) teleskop aletlerini ayırır: Hubble'ınkiler ayrı düğüm, SDO ve Fermi'ninkiler gövdeye değmeyen parça kümeleri.
# Biçime dokunulmaz; yalnız kesilir, ortalanır. Girdi klasörü: sıkıştırması açılmış hubbleB.glb, cos.glb, sdo.glb, fermi.glb (Blender'ın Draco okuyucusu yoksa: gltf-transform copy).
# Kullanım: python3 tools/alet/kesim.py <girdi> <çıktı> [ad …]   sonra: node tools/model/tip_sikistir.mjs <çıktı> site/public/alet
import math, os, sys
import bpy, bmesh
from mathutils import Matrix, Vector

GIRDI, CIKTI, YALNIZ = sys.argv[1], sys.argv[2], set(sys.argv[3:])
KAYNAK = {  # ad: (dosya, düğüm ya da parçayı seçen koşul (kutu ortası m, boyu b; model birimi), Z çevresinde dönüş: alet öne baksın)
    'acs': ('hubbleB', 'adv_cam', 180), 'fgs': ('hubbleB', 'fgs1', 180), 'cos': ('cos', None, 0),
    'aia': ('sdo', lambda m, b: m.z > 7 and m.x < -6.36 and abs(m.y) < 6.6, 90),
    'hmi': ('sdo', lambda m, b: m.z > 8.5 and m.x > 6.2 and 0.2 < m.y < 6, -90),
    'eve': ('sdo', lambda m, b: m.z > 8.5 and m.x > 6.2 and -6.2 < m.y < -0.2, -90),
    'gbm': ('fermi', lambda m, b: (m - Vector((3.02, -2.26, -1.09))).length < 0.35 and max(b) < 1, -60),
}


def oku(dosya, dugum):
    """modeli açar, seçilen düğümün ağlarını dünya konumunda tek ağa toplar; malzemeler adıyla taşınır"""
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(GIRDI, dosya + '.glb'))
    kok = bpy.data.objects[dugum] if isinstance(dugum, str) else None
    b, malzeme = bmesh.new(), []
    for o in [kok, *kok.children_recursive] if kok else bpy.context.scene.objects:
        if o.type != 'MESH': continue
        me = o.data.copy(); me.transform(o.matrix_world); yer = []
        if o.matrix_world.is_negative: me.flip_normals()
        for m in me.materials:
            if m not in malzeme: malzeme.append(m)
            yer.append(malzeme.index(m))
        n = len(b.faces); b.from_mesh(me); b.faces.ensure_lookup_table()
        for f in b.faces[n:]: f.material_index = yer[f.material_index] if yer else 0
    return b, malzeme


def kumeler(b):
    """aynı noktada buluşan yüzeylerin kümeleri (NASA modellerinde komşu yüzlerin köşeleri ayrı ayrı yazılı)"""
    ata = {}
    def kok(k):
        while ata.setdefault(k, k) != k: ata[k] = k = ata[ata[k]]
        return k
    nokta = lambda v: tuple(round(c / 0.002) for c in v.co)
    for f in b.faces:
        ilk = kok(nokta(f.verts[0]))
        for v in f.verts[1:]: ata[kok(nokta(v))] = ilk = kok(ilk)
    kume = {}
    for f in b.faces: kume.setdefault(kok(nokta(f.verts[0])), []).append(f)
    return kume.values()


def kutusu(yuzler):
    k = [v.co for f in yuzler for v in f.verts]
    lo, hi = (Vector([sec(c[i] for c in k) for i in range(3)]) for sec in (min, max))
    return (lo + hi) / 2, hi - lo


def yaz(ad, b, malzeme, derece):
    orta, boy = kutusu(b.faces)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=max(boy) * 1e-4); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=max(boy) * 1e-4)
    b.transform(Matrix.Rotation(math.radians(derece), 4, 'Z') @ Matrix.Translation(-orta))
    me = bpy.data.meshes.new(ad); kullanilan = sorted({f.material_index for f in b.faces})
    for f in b.faces: f.material_index = kullanilan.index(f.material_index)
    b.to_mesh(me); b.free()
    if not malzeme:                                                          # NASA renk vermemiş: açık gri, mat (malzemesiz dosyayı tarayıcı tam metal sayar)
        gri = bpy.data.materials.new('gri'); gri.use_nodes = True; malzeme, kullanilan = [gri], [0]
        gri.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.6, 0.6, 0.58, 1)
    for i in kullanilan:
        me.materials.append(malzeme[i]); k = malzeme[i].node_tree.nodes.get('Principled BSDF')
        if k and not k.inputs['Metallic'].is_linked: k.inputs['Metallic'].default_value = min(k.inputs['Metallic'].default_value, 0.3)   # sitede yansıyacak ortam yok: tam metal kapkara görünür
    for a in ('custom_normal', 'sharp_face'):                                # kesilen yüzeylerin yazılı normalleri: açıdan yeniden
        if a in me.attributes: me.attributes.remove(me.attributes[a])
    me.set_sharp_from_angle(angle=math.radians(20))
    for x in list(bpy.data.objects): bpy.data.objects.remove(x)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(ad, me))
    bpy.ops.export_scene.gltf(filepath=os.path.join(CIKTI, ad + '.glb'), export_format='GLB')
    print('yazıldı', ad, [round(x, 2) for x in boy], len(me.polygons), 'yüzey')


os.makedirs(CIKTI, exist_ok=True)
for ad, (dosya, sec, derece) in KAYNAK.items():
    if YALNIZ and ad not in YALNIZ: continue
    b, malzeme = oku(dosya, sec)
    if callable(sec): bmesh.ops.delete(b, geom=[f for k in kumeler(b) if not sec(*kutusu(k)) for f in k], context='FACES')
    yaz(ad, b, malzeme, derece)
