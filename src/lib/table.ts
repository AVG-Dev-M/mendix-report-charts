import { ChartData } from "./types";

export interface TableModel {
    columns: string[];
    rows: Array<Array<string | number | null>>;
}

/** Table form of the data: the JSON columns/rows when given, otherwise label + one column per series. */
export function toTable(d: ChartData, totalText: string): TableModel {
    if (d.columns && d.columns.length && d.rows) {
        return { columns: d.columns, rows: d.rows };
    }
    const columns = [d.axisLabel || ""];
    if (d.series.length <= 1) {
        columns.push(d.series[0]?.name || d.measureLabel || "");
    } else {
        d.series.forEach(s => columns.push(s.name));
        columns.push(totalText);
    }
    const rows = d.labels.map((label, i) => {
        const r: Array<string | number | null> = [label];
        let sum = 0;
        let any = false;
        d.series.forEach(s => {
            const v = s.values[i];
            r.push(v ?? null);
            if (v !== null && v !== undefined) {
                sum += v;
                any = true;
            }
        });
        if (d.series.length > 1) {
            r.push(any ? Math.round(sum * 100) / 100 : null);
        }
        return r;
    });
    return { columns, rows };
}
