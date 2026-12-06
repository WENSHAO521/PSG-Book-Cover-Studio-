import provenance from '../../cover/masters/art/provenance.json';
const ARTWORK_ASSETS = provenance.map((r) => ({
    id: r.id,
    kind: 'artwork',
    title: [r.artist, r.title, r.date].filter(Boolean).join('，'),
    license: r.rights,
    rightsNote: r.rightsBasis,
    sourcePage: r.sourcePage,
    file: 'cover/masters/art/' + r.preview.file,
    sha256: r.preview.sha256,
    printReady: r.uses.every((u) => u.printReady),
    reviewed: r.visuallyReviewed,
}));
export const COVER_ASSETS = ARTWORK_ASSETS;
export const coverAsset = (id) => COVER_ASSETS.find((a) => a.id === id);
