# Merge a many-node GLB into one mesh per material, keeping original normals (hard edges).
import sys, numpy as np, trimesh
from trimesh.visual.material import PBRMaterial

src, dst = sys.argv[1], sys.argv[2]
scene = trimesh.load(src, force='scene', process=False)
groups = {}
tris = 0
for node in scene.graph.nodes_geometry:
    T, gname = scene.graph[node]
    g = scene.geometry[gname]
    if not isinstance(g, trimesh.Trimesh) or len(g.faces) == 0:
        continue
    mat = getattr(g.visual, 'material', None)
    col = tuple(np.round(np.asarray(getattr(mat, 'baseColorFactor', None) if mat is not None and getattr(mat, 'baseColorFactor', None) is not None else [128,128,128,255])).astype(int))
    met = round(float(getattr(mat, 'metallicFactor', 0) or 0), 2)
    rou = round(float(getattr(mat, 'roughnessFactor', 1) if getattr(mat, 'roughnessFactor', None) is not None else 1), 2)
    key = (col, met, rou)
    n = g.vertex_normals  # normals from file (process=False keeps them)
    v = trimesh.transformations.transform_points(g.vertices, T)
    R = T[:3, :3]
    nn = n @ R.T
    nn /= np.linalg.norm(nn, axis=1, keepdims=True).clip(1e-12)
    groups.setdefault(key, []).append((v, g.faces, nn))
    tris += len(g.faces)

out = trimesh.Scene()
for i, ((col, met, rou), parts) in enumerate(groups.items()):
    vs, fs, ns, off = [], [], [], 0
    for v, f, n in parts:
        vs.append(v); fs.append(f + off); ns.append(n); off += len(v)
    m = trimesh.Trimesh(np.vstack(vs), np.vstack(fs), vertex_normals=np.vstack(ns), process=False)
    # KiCad writes sRGB colors; glTF factors are linear.
    lin = [((c / 255) / 12.92 if c / 255 <= 0.04045 else (((c / 255) + 0.055) / 1.055) ** 2.4) for c in col[:3]]
    a = col[3] / 255
    blend = a < 0.88  # soldermask: let copper show through
    m.visual = trimesh.visual.TextureVisuals(material=PBRMaterial(baseColorFactor=lin + [a if blend else 1.0], metallicFactor=met, roughnessFactor=rou, doubleSided=True, alphaMode='BLEND' if blend else 'OPAQUE'))
    out.add_geometry(m, geom_name=f'mat{i}')
out.export(dst, include_normals=True)
print(f'{src}: {len(scene.geometry)} parts -> {len(groups)} meshes, {tris:,} triangles')
