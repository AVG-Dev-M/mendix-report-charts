export type ChartType =
    | "kpi"
    | "column"
    | "stackedColumn"
    | "bar"
    | "line"
    | "area"
    | "pie"
    | "donut"
    | "table"
    | "matrix";

export interface Series {
    name: string;
    values: Array<number | null>;
}

/** The data the chart draws. Also the JSON contract of JSON mode (see README). */
export interface ChartData {
    title?: string;
    chartType?: ChartType;
    labels: string[];
    series: Series[];
    total?: number | null;
    columns?: string[];
    rows?: Array<Array<string | number | null>>;
    measureLabel?: string;
    axisLabel?: string;
    period?: string;
    filters?: string[];
    warning?: string;
    error?: string;
    generatedAt?: string;
    showValues?: boolean;
    showTotal?: boolean;
}

export interface ChartTexts {
    empty: string;
    others: string;
    blank: string;
    total: string;
}

const JSON_TYPES: Record<string, ChartType> = {
    kpi: "kpi",
    column: "column",
    stackedcolumn: "stackedColumn",
    bar: "bar",
    line: "line",
    area: "area",
    pie: "pie",
    donut: "donut",
    table: "table",
    matrix: "matrix"
};

/** Accepts both "StackedColumn" (server engine) and "stackedColumn" (widget) spellings. */
export function normalizeChartType(value: unknown): ChartType | undefined {
    if (typeof value !== "string" || !value) {
        return undefined;
    }
    return JSON_TYPES[value.toLowerCase()];
}
