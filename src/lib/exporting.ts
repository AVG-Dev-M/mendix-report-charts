import { TableModel } from "./table";

function download(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(v: string | number | null): string {
    if (v === null || v === undefined) {
        return "";
    }
    const s = String(v);
    return /[",;\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** CSV with a BOM so Excel opens UTF-8 text (Arabic and other scripts) correctly. */
export function exportCsv(t: TableModel, fileName: string): void {
    const lines = [t.columns.map(csvCell).join(",")].concat(t.rows.map(r => r.map(csvCell).join(",")));
    download(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), fileName + ".csv");
}

/**
 * PNG of the chart area. SVG charts are copied with their computed styles inlined, drawn on a canvas at 2x,
 * then downloaded. HTML parts (legend, KPI card, table) are not part of the image.
 */
export function exportPng(container: HTMLElement, fileName: string, background: string): void {
    const svg = container.querySelector("svg");
    if (!svg) {
        return;
    }
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const src = svg.querySelectorAll("*");
    const dst = clone.querySelectorAll("*");
    const props = [
        "fill",
        "stroke",
        "stroke-width",
        "font-size",
        "font-family",
        "font-weight",
        "opacity",
        "fill-opacity"
    ];
    src.forEach((node, i) => {
        const cs = getComputedStyle(node as Element);
        const style = props.map(p => `${p}:${cs.getPropertyValue(p)}`).join(";");
        (dst[i] as Element).setAttribute("style", style);
    });
    const box = svg.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    clone.setAttribute("width", String(w));
    clone.setAttribute("height", String(h));
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const xml = new XMLSerializer().serializeToString(clone);
    const img = new Image();
    img.onload = () => {
        const scale = 2;
        const canvas = document.createElement("canvas");
        canvas.width = w * scale;
        canvas.height = h * scale;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
            return;
        }
        ctx.fillStyle = background || "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(b => b && download(b, fileName + ".png"), "image/png");
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
}
