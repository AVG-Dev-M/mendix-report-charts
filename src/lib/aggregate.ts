import { ChartData, ChartTexts, Series } from "./types";

export type Aggregation = "count" | "sum" | "average" | "min" | "max";
export type DateBucket = "none" | "day" | "week" | "month" | "quarter" | "year";
export type SortMode = "valueDesc" | "valueAsc" | "labelAsc" | "labelDesc";

/** One source row, already read from Mendix. */
export interface InputRow<T = unknown> {
    /** Raw group value: Date for date attributes, otherwise anything (only used for dates). */
    groupRaw: unknown;
    /** Display text of the group value (enum caption, formatted number, ...). Empty = blank. */
    groupText: string;
    seriesText?: string;
    value: number | null;
    /** The source object, passed back to the click action. */
    item?: T;
}

export interface AggregateOptions {
    hasGroup: boolean;
    hasSeries: boolean;
    aggregation: Aggregation;
    bucket: DateBucket;
    sort: SortMode;
    topN: number;
    showOthers: boolean;
    measureLabel: string;
    texts: ChartTexts;
}

export interface AggregateResult<T = unknown> {
    data: ChartData;
    /** First source object per label, for the click action. */
    itemByLabel: Map<string, T>;
}

interface Acc {
    count: number;
    sum: number;
    min: number;
    max: number;
    n: number; // number of non-empty values
}

function newAcc(): Acc {
    return { count: 0, sum: 0, min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY, n: 0 };
}

function add(acc: Acc, v: number | null): void {
    acc.count++;
    if (v !== null && !isNaN(v)) {
        acc.sum += v;
        acc.n++;
        acc.min = Math.min(acc.min, v);
        acc.max = Math.max(acc.max, v);
    }
}

function merge(into: Acc, from: Acc): void {
    into.count += from.count;
    into.sum += from.sum;
    into.n += from.n;
    into.min = Math.min(into.min, from.min);
    into.max = Math.max(into.max, from.max);
}

function result(acc: Acc | undefined, agg: Aggregation): number | null {
    if (!acc) {
        return null;
    }
    switch (agg) {
        case "count":
            return acc.count;
        case "sum":
            return acc.n ? round(acc.sum) : 0;
        case "average":
            return acc.n ? round(acc.sum / acc.n) : null;
        case "min":
            return acc.n ? acc.min : null;
        case "max":
            return acc.n ? acc.max : null;
    }
}

function round(v: number): number {
    return Math.round(v * 100) / 100;
}

const pad = (n: number, w = 2): string => String(n).padStart(w, "0");

/** ISO week: [year, week]. */
function isoWeek(d: Date): [number, number] {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return [t.getUTCFullYear(), week];
}

/** Start of the bucket that holds d (local time). */
function bucketStart(d: Date, b: DateBucket): Date {
    switch (b) {
        case "year":
            return new Date(d.getFullYear(), 0, 1);
        case "quarter":
            return new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
        case "month":
            return new Date(d.getFullYear(), d.getMonth(), 1);
        case "week": {
            const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
            const day = s.getDay() || 7; // Monday = start (ISO)
            s.setDate(s.getDate() - (day - 1));
            return s;
        }
        default:
            return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }
}

function nextBucket(d: Date, b: DateBucket): Date {
    switch (b) {
        case "year":
            return new Date(d.getFullYear() + 1, 0, 1);
        case "quarter":
            return new Date(d.getFullYear(), d.getMonth() + 3, 1);
        case "month":
            return new Date(d.getFullYear(), d.getMonth() + 1, 1);
        case "week":
            return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7);
        default:
            return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    }
}

/** Sortable key and label of a date bucket. */
function bucketKeyLabel(d: Date, b: DateBucket): [string, string] {
    const y = d.getFullYear();
    switch (b) {
        case "year":
            return [String(y), String(y)];
        case "quarter": {
            const q = Math.floor(d.getMonth() / 3) + 1;
            return [`${y}-${q}`, `${y} Q${q}`];
        }
        case "month":
            return [`${y}-${pad(d.getMonth() + 1)}`, `${y}-${pad(d.getMonth() + 1)}`];
        case "week": {
            const [wy, w] = isoWeek(d);
            return [`${wy}-${pad(w)}`, `${wy}-W${pad(w)}`];
        }
        default:
            return [
                `${y}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
                `${y}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
            ];
    }
}

const MAX_FILLED_BUCKETS = 1000;

/**
 * Groups and aggregates rows into labels and series, the same way the Report Builder engine does on the server:
 * date buckets with empty periods filled, sorting, Top N with "Others", and an overall total.
 */
export function aggregate<T>(rows: Array<InputRow<T>>, o: AggregateOptions): AggregateResult<T> {
    const blank = o.texts.blank;
    const dateAxis =
        o.hasGroup &&
        o.bucket !== "none" &&
        rows.some(r => r.groupRaw instanceof Date) &&
        rows.every(r => r.groupRaw === null || r.groupRaw === undefined || r.groupRaw instanceof Date);

    const labelOrder = new Map<string, string>(); // label -> sort key
    const seriesNames: string[] = [];
    const seriesSeen = new Set<string>();
    const cells = new Map<string, Map<string, Acc>>(); // label -> series -> acc
    const overall = newAcc();
    const itemByLabel = new Map<string, T>();
    let minDate: Date | null = null;
    let maxDate: Date | null = null;

    for (const r of rows) {
        let label: string;
        let key: string;
        if (!o.hasGroup) {
            label = o.measureLabel;
            key = label;
        } else if (dateAxis && r.groupRaw instanceof Date) {
            const start = bucketStart(r.groupRaw, o.bucket);
            [key, label] = bucketKeyLabel(start, o.bucket);
            if (!minDate || start < minDate) {
                minDate = start;
            }
            if (!maxDate || start > maxDate) {
                maxDate = start;
            }
        } else {
            label = r.groupText && r.groupText.length ? r.groupText : blank;
            key = dateAxis ? "~" : label; // blanks last on a date axis
        }
        const series = o.hasSeries ? (r.seriesText && r.seriesText.length ? r.seriesText : blank) : o.measureLabel;
        if (!labelOrder.has(label)) {
            labelOrder.set(label, key);
        }
        if (!seriesSeen.has(series)) {
            seriesSeen.add(series);
            seriesNames.push(series);
        }
        let row = cells.get(label);
        if (!row) {
            row = new Map();
            cells.set(label, row);
        }
        let acc = row.get(series);
        if (!acc) {
            acc = newAcc();
            row.set(series, acc);
        }
        add(acc, r.value);
        add(overall, r.value);
        if (r.item !== undefined && !itemByLabel.has(label)) {
            itemByLabel.set(label, r.item);
        }
    }

    // fill empty date buckets so line charts have no gaps
    if (dateAxis && minDate && maxDate) {
        let d = minDate;
        let guard = 0;
        while (d <= maxDate && guard < MAX_FILLED_BUCKETS) {
            const [key, label] = bucketKeyLabel(d, o.bucket);
            if (!labelOrder.has(label)) {
                labelOrder.set(label, key);
            }
            d = nextBucket(d, o.bucket);
            guard++;
        }
    }

    let labels = Array.from(labelOrder.keys());
    const labelTotal = (l: string): number => {
        const row = cells.get(l);
        if (!row) {
            return 0;
        }
        const all = newAcc();
        row.forEach(a => merge(all, a));
        return result(all, o.aggregation) ?? 0;
    };

    if (dateAxis) {
        labels.sort((a, b) =>
            labelOrder.get(a)! < labelOrder.get(b)! ? -1 : labelOrder.get(a)! > labelOrder.get(b)! ? 1 : 0
        );
    } else if (o.hasGroup) {
        const totals = new Map(labels.map(l => [l, labelTotal(l)]));
        const byLabel = (a: string, b: string): number =>
            a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
        switch (o.sort) {
            case "valueAsc":
                labels.sort((a, b) => totals.get(a)! - totals.get(b)!);
                break;
            case "labelAsc":
                labels.sort(byLabel);
                break;
            case "labelDesc":
                labels.sort((a, b) => byLabel(b, a));
                break;
            default:
                labels.sort((a, b) => totals.get(b)! - totals.get(a)!);
        }
    }

    // Top N + Others (Others only adds up for count and sum)
    if (o.topN > 0 && labels.length > o.topN && !dateAxis) {
        const keep = labels.slice(0, o.topN);
        if (o.showOthers && (o.aggregation === "count" || o.aggregation === "sum")) {
            const others = new Map<string, Acc>();
            for (const l of labels.slice(o.topN)) {
                cells.get(l)?.forEach((acc, s) => {
                    let into = others.get(s);
                    if (!into) {
                        into = newAcc();
                        others.set(s, into);
                    }
                    merge(into, acc);
                });
            }
            cells.set(o.texts.others, others);
            keep.push(o.texts.others);
        }
        labels = keep;
    }

    const series: Series[] = seriesNames.map(name => ({
        name,
        values: labels.map(l => {
            const acc = cells.get(l)?.get(name);
            if (!acc) {
                return dateAxis && !o.hasSeries
                    ? o.aggregation === "count" || o.aggregation === "sum"
                        ? 0
                        : null
                    : null;
            }
            return result(acc, o.aggregation);
        })
    }));
    if (dateAxis && o.hasSeries) {
        // stacked / multi-series date charts: empty buckets are 0 for count and sum
        if (o.aggregation === "count" || o.aggregation === "sum") {
            series.forEach(s => (s.values = s.values.map(v => (v === null ? 0 : v))));
        }
    }

    const total = rows.length === 0 && o.aggregation !== "count" ? null : result(overall, o.aggregation);

    return {
        data: {
            labels,
            series,
            total,
            measureLabel: o.measureLabel
        },
        itemByLabel
    };
}
