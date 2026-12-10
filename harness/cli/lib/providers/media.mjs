// What each kind of generated media is: the manifest kinds it may fill, the file types it writes,
// and how its bytes are checked and summarised before they enter game/assets/.
// A new domain (audio, video, ...) is one row here; its providers are files next to this one.

// A game package allows 64 MiB per file (CONTRIBUTING.md).
export const FILE_LIMIT = 64 * 1024 * 1024;

function pngSize(body) {
  if (body.length < 24 || body.toString('ascii', 1, 4) !== 'PNG') return {};
  return { size: { w: body.readUInt32BE(16), h: body.readUInt32BE(20) } };
}

/** Check the GLB container and count placed triangles, so the manifest can record the model budget. */
export function glbSummary(body) {
  if (body.length < 20 || body.toString('ascii', 0, 4) !== 'glTF' || body.readUInt32LE(4) !== 2 ||
      body.readUInt32LE(8) !== body.length) {
    throw new Error('the download is not a complete glTF 2.0 binary (GLB)');
  }
  const jsonLength = body.readUInt32LE(12);
  if (body.toString('ascii', 16, 20) !== 'JSON' || 20 + jsonLength > body.length) {
    throw new Error('the GLB has no JSON chunk');
  }
  const gltf = JSON.parse(body.toString('utf8', 20, 20 + jsonLength));
  const accessors = gltf.accessors ?? [];
  const meshTriangles = (gltf.meshes ?? []).map((mesh) => (mesh.primitives ?? []).reduce((sum, primitive) => {
    const count = accessors[primitive.indices ?? primitive.attributes?.POSITION]?.count ?? 0;
    const mode = primitive.mode ?? 4;
    return sum + (mode === 4 ? Math.floor(count / 3) : [5, 6].includes(mode) ? Math.max(0, count - 2) : 0);
  }, 0));
  const used = (gltf.nodes ?? []).filter((node) => Number.isInteger(node.mesh)).map((node) => node.mesh);
  const triangles = (used.length ? used : meshTriangles.map((_, index) => index))
    .reduce((sum, index) => sum + (meshTriangles[index] ?? 0), 0);
  return { triangles, meshes: meshTriangles.length };
}

// describe(body) returns the fields the manifest entry records; it throws on bytes of the wrong type.
export const MEDIA = {
  image: {
    kinds: ['sprite', 'background', 'ui', 'icon', 'tile', 'texture', 'reference'], defaultKind: 'sprite',
    extensions: ['.png', '.jpg', '.jpeg', '.webp'], describe: pngSize,
  },
  mesh: {
    kinds: ['model'], defaultKind: 'model', extensions: ['.glb'],
    describe: (body) => ({ triangles: glbSummary(body).triangles }),
  },
  audio: {
    kinds: ['audio'], defaultKind: 'audio', extensions: ['.mp3', '.ogg', '.wav', '.m4a'], describe: () => ({}),
  },
  video: {
    kinds: ['video', 'animation'], defaultKind: 'video', extensions: ['.mp4', '.webm'], describe: () => ({}),
  },
};
