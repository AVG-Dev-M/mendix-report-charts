import { ChartData, normalizeChartType } from "./types";

function num(v: unknown): number | null {
    if (v === null || v === undefined || v === "") {
        return null;
    }
    const n = typeof v === "number" ? v : Number(v);
    return isNaN(n) ? null : n;
}

/** Reads the JSON result; never throws. Unknown fields are ignored. */
export function parseChartJson(text: string | undefined): ChartData {
    if (!text || !text.trim()) {
        return { labels: [], series: [] };
    }
    let o: any;
    try {
        o = JSON.parse(text);
    } catch {
        return { labels: [], series: [], error: "The chart data could not be read (invalid JSON)." };
    }
    if (!o || typeof o !== "object") {
        return { labels: [], series: [] };
    }
    const labels: string[] = Array.isArray(o.labels)
        ? o.labels.map((l: unknown) => (l === null || l === undefined ? "" : String(l)))
        : [];
    const series = Array.isArray(o.series)
        ? o.series.map((s: any) => ({
              name: s && s.name !== undefined && s.name !== null ? String(s.name) : "",
              values: Array.isArray(s?.values) ? s.values.map(num) : []
          }))
        : [];
    return {
        title: typeof o.title === "string" ? o.title : undefined,
        chartType: normalizeChartType(o.chartType),
        labels,
        series,
        total: num(o.total),
        columns: Array.isArray(o.columns) ? o.columns.map((c: unknown) => String(c ?? "")) : undefined,
        rows: Array.isArray(o.rows) ? o.rows.filter(Array.isArray) : undefined,
        measureLabel: typeof o.measureLabel === "string" ? o.measureLabel : undefined,
        axisLabel: typeof o.axisLabel === "string" ? o.axisLabel : undefined,
        period: typeof o.period === "string" ? o.period : undefined,
        filters: Array.isArray(o.filters) ? o.filters.map((f: unknown) => String(f)) : undefined,
        warning: typeof o.warning === "string" ? o.warning : undefined,
        error: typeof o.error === "string" ? o.error : undefined,
        generatedAt: typeof o.generatedAt === "string" ? o.generatedAt : undefined,
        showValues: typeof o.showValues === "boolean" ? o.showValues : undefined,
        showTotal: typeof o.showTotal === "boolean" ? o.showTotal : undefined
    };
}
