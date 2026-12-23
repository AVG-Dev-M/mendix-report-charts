/** Short number for axes and value labels: 1.2k, 3.4M. */
export function fmt(v: number | null | undefined): string {
    if (v === null || v === undefined || isNaN(v)) {
        return "–";
    }
    const a = Math.abs(v);
    if (a >= 1e6) {
        return (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    }
    if (a >= 1e4) {
        return (v / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
    }
    if (Math.round(v) === v) {
        return String(v);
    }
    return v.toFixed(2).replace(/0$/, "").replace(/\.0$/, "");
}

/** Full number with grouping, at most 2 decimals, in the browser's locale. */
export function full(v: number | null | undefined): string {
    if (v === null || v === undefined || isNaN(v)) {
        return "–";
    }
    return (Math.round(v * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function short(s: string, n: number): string {
    const t = s ?? "";
    return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

/** A round axis maximum: 1, 2, 2.5, 5 or 10 times a power of ten. */
export function niceMax(m: number): number {
    if (!(m > 0)) {
        return 1;
    }
    const p = Math.pow(10, Math.floor(Math.log10(m)));
    const f = m / p;
    const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return n * p;
}

export const DEFAULT_PALETTE = [
    "#2563eb",
    "#16a34a",
    "#f59e0b",
    "#dc2626",
    "#7c3aed",
    "#0891b2",
    "#db2777",
    "#65a30d",
    "#ea580c",
    "#475569"
];
