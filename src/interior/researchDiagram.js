const validId = /^[A-Za-z][A-Za-z0-9_-]{0,15}$/;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const point = (n) => ({ x: 120 + 240 * (n.column - 1), y: 60 + 120 * (n.row - 1) });
const halfW = 94, halfH = 42;
function segment(a, b) {
    const p = point(a), q = point(b), dx = q.x - p.x, dy = q.y - p.y;
    const t = 1 / Math.max(Math.abs(dx) / halfW, Math.abs(dy) / halfH);
    return { x1: p.x + dx * t, y1: p.y + dy * t, x2: q.x - dx * t, y2: q.y - dy * t };
}
function hitsNode(a, b, n) {
    const s = segment(a, b), p = point(n);
    // Liang–Barsky clipping against an expanded node boundary.
    let lo = 0, hi = 1;
    for (const [origin, delta, min, max] of [[s.x1, s.x2 - s.x1, p.x - halfW - 4, p.x + halfW + 4], [s.y1, s.y2 - s.y1, p.y - halfH - 4, p.y + halfH + 4]]) {
        if (!delta) {
            if (origin < min || origin > max)
                return false;
            continue;
        }
        const u = (min - origin) / delta, v = (max - origin) / delta;
        lo = Math.max(lo, Math.min(u, v));
        hi = Math.min(hi, Math.max(u, v));
        if (lo > hi)
            return false;
    }
    return true;
}
/** Pipe records, one-based coordinates in a bounded 3×3 grid.
 * Labels are plain text, not HTML, and never interpreted as code. */
export function parseResearchDiagram(lines) {
    const nodes = [], edges = [];
    for (const line of lines) {
        if (!line.trim())
            continue;
        const cells = line.split('|').map(s => s.trim());
        if (cells[0] === 'node' && cells.length === 5) {
            const [, id, col, row, label] = cells;
            if (!id || !validId.test(id) || !label || Array.from(label).length > 24 || !/^[123]$/.test(col ?? '') || !/^[123]$/.test(row ?? ''))
                return;
            if (nodes.some(n => n.id === id || (n.column === Number(col) && n.row === Number(row))))
                return;
            nodes.push({ id, column: Number(col), row: Number(row), label });
        }
        else if (cells[0] === 'edge' && cells.length === 4) {
            const [, from, to, label] = cells;
            if (!from || !to || from === to || !label || Array.from(label).length > 80)
                return;
            if (edges.some(e => (e.from === from && e.to === to) || (e.from === to && e.to === from)))
                return;
            edges.push({ from, to, label });
        }
        else
            return;
    }
    if (nodes.length < 2 || nodes.length > 9 || !edges.length || edges.length > 12)
        return;
    for (const edge of edges) {
        const a = nodes.find(n => n.id === edge.from), b = nodes.find(n => n.id === edge.to);
        if (!a || !b || nodes.some(n => n !== a && n !== b && hitsNode(a, b, n)))
            return;
    }
    return { nodes, edges };
}
export function diagramText(graph) {
    const label = (id) => graph.nodes.find(n => n.id === id)?.label ?? id;
    return [...graph.nodes.map(n => n.id + ' — ' + n.label), ...graph.edges.map((e, i) => (i + 1) + '. ' + label(e.from) + ' → ' + label(e.to) + ' — ' + e.label)];
}
export function diagramSVG(graph) {
    const maxRow = Math.max(...graph.nodes.map(n => n.row));
    const height = maxRow * 120;
    const edges = graph.edges.map((e, i) => {
        const s = segment(graph.nodes.find(n => n.id === e.from), graph.nodes.find(n => n.id === e.to));
        const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1), x = s.x2, y = s.y2;
        const a = [x - 13 * Math.cos(angle - .48), y - 13 * Math.sin(angle - .48)], b = [x - 13 * Math.cos(angle + .48), y - 13 * Math.sin(angle + .48)];
        const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2;
        return '<g><path d="M' + s.x1 + ' ' + s.y1 + 'L' + x + ' ' + y + '" fill="none" stroke="#333" stroke-width="2"/><path d="M' + a.join(' ') + 'L' + x + ' ' + y + 'L' + b.join(' ') + '" fill="none" stroke="#333" stroke-width="2"/><circle cx="' + mx + '" cy="' + my + '" r="11" fill="#fff" stroke="#555"/><text x="' + mx + '" y="' + (my + 5) + '" font-size="14" text-anchor="middle">' + (i + 1) + '</text></g>';
    }).join('');
    const nodes = graph.nodes.map(n => {
        const p = point(n), chars = Array.from(n.label), lines = [];
        for (let i = 0; i < chars.length; i += 8)
            lines.push(chars.slice(i, i + 8).join(''));
        return '<g><rect x="' + (p.x - halfW) + '" y="' + (p.y - halfH) + '" width="' + 2 * halfW + '" height="' + 2 * halfH + '" fill="#fff" stroke="#333" stroke-width="1.5"/>' + lines.map((line, i) => '<text x="' + p.x + '" y="' + (p.y + 6 + (i - (lines.length - 1) / 2) * 22) + '" text-anchor="middle" font-size="19">' + esc(line) + '</text>').join('') + '</g>';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 ' + height + '" width="720" height="' + height + '" role="img" aria-label="' + esc(diagramText(graph).join('; ')) + '" font-family="sans-serif" fill="#222">' + edges + nodes + '</svg>';
}
