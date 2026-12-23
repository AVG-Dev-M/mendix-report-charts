import { CSSProperties, Fragment, ReactElement, ReactNode } from "react";
import { ChartData, ChartTexts, ChartType } from "../lib/types";
import { fmt, full, niceMax, short } from "../lib/format";
import { toTable } from "../lib/table";

export interface ChartProps {
    data: ChartData;
    type: ChartType;
    palette: string[];
    height: number;
    showValues: boolean;
    showLegend: boolean;
    texts: ChartTexts;
    onPointClick?: (label: string) => void;
}

const color = (palette: string[], i: number): string => palette[i % palette.length];
// the colour is also passed as a variable, so print styles can restore it when the theme resets backgrounds for print
const swatch = (c: string): CSSProperties => ({ background: c, ["--rbc-c" as string]: c } as CSSProperties);

function tipText(d: ChartData, label: string, seriesName: string, v: number | null): string {
    return label + (d.series.length > 1 ? " · " + seriesName : "") + ": " + full(v);
}

function maxValue(d: ChartData, stacked: boolean): number {
    let m = 0;
    d.labels.forEach((_, i) => {
        if (stacked) {
            let s = 0;
            d.series.forEach(se => (s += Math.max(0, se.values[i] ?? 0)));
            m = Math.max(m, s);
        } else {
            d.series.forEach(se => (m = Math.max(m, se.values[i] ?? 0)));
        }
    });
    return m;
}

function Legend({ d, palette }: { d: ChartData; palette: string[] }): ReactElement | null {
    if (d.series.length < 2) {
        return null;
    }
    return (
        <div className="rbc-legend">
            {d.series.map((s, i) => (
                <span className="rbc-legend-item" key={i}>
                    <span className="rbc-swatch" style={swatch(color(palette, i))} />
                    <span>{s.name}</span>
                </span>
            ))}
        </div>
    );
}

/** Column, stacked column, line and area: vertical value axis. */
function XYChart(p: ChartProps): ReactElement {
    const { data: d, type, palette, showValues } = p;
    const W = 640;
    const H = Math.max(160, p.height);
    const L = 52;
    const R = 12;
    const T = 16;
    const B = 64;
    const n = d.labels.length;
    const stacked = type === "stackedColumn";
    const max = niceMax(maxValue(d, stacked));
    const pw = W - L - R;
    const ph = H - T - B;
    const step = pw / Math.max(n, 1);
    const every = Math.max(1, Math.ceil(n / 14));
    const y = (v: number): number => T + ph - (ph * v) / max;
    const clickable = !!p.onPointClick;
    const click = (label: string): (() => void) | undefined => (clickable ? () => p.onPointClick!(label) : undefined);
    const parts: ReactNode[] = [];

    for (let g = 0; g <= 4; g++) {
        const gy = T + ph - (ph * g) / 4;
        parts.push(<line key={"g" + g} x1={L} x2={W - R} y1={gy} y2={gy} className="rbc-gridline" />);
        parts.push(
            <text key={"gt" + g} x={L - 6} y={gy + 4} className="rbc-axis-text" textAnchor="end">
                {fmt((max * g) / 4)}
            </text>
        );
    }
    d.labels.forEach((lab, i) => {
        if (i % every !== 0) {
            return;
        }
        const x = L + step * i + step / 2;
        const ty = H - B + 16;
        parts.push(
            <text
                key={"x" + i}
                x={x}
                y={ty}
                className="rbc-axis-text"
                textAnchor={n > 6 ? "end" : "middle"}
                transform={n > 6 ? `rotate(-35 ${x} ${ty})` : undefined}
            >
                {short(lab, 14)}
            </text>
        );
    });

    if (type === "line" || type === "area") {
        d.series.forEach((s, si) => {
            const pts: Array<[number, number, number, string]> = [];
            s.values.forEach((v, i) => {
                if (v !== null && v !== undefined) {
                    pts.push([L + step * i + step / 2, y(v), v, d.labels[i]]);
                }
            });
            if (!pts.length) {
                return;
            }
            const c = color(palette, si);
            if (type === "area") {
                const a =
                    `M${pts[0][0]},${T + ph} ` +
                    pts.map(q => `L${q[0]},${q[1]}`).join(" ") +
                    ` L${pts[pts.length - 1][0]},${T + ph} Z`;
                parts.push(<path key={"a" + si} d={a} className="rbc-area" style={{ fill: c }} />);
            }
            parts.push(
                <polyline
                    key={"l" + si}
                    points={pts.map(q => `${q[0]},${q[1]}`).join(" ")}
                    className="rbc-line"
                    style={{ stroke: c }}
                />
            );
            pts.forEach((q, i) => {
                parts.push(
                    <circle
                        key={`d${si}-${i}`}
                        cx={q[0]}
                        cy={q[1]}
                        r={3.5}
                        className={"rbc-dot" + (clickable ? " rbc-clickable" : "")}
                        style={{ fill: c }}
                        onClick={click(q[3])}
                    >
                        <title>{tipText(d, q[3], s.name, q[2])}</title>
                    </circle>
                );
                if (showValues && pts.length <= 24) {
                    parts.push(
                        <text key={`v${si}-${i}`} x={q[0]} y={q[1] - 8} className="rbc-value-text" textAnchor="middle">
                            {fmt(q[2])}
                        </text>
                    );
                }
            });
        });
    } else {
        const groups = stacked ? 1 : Math.max(1, d.series.length);
        const bw = Math.max(2, (step * 0.72) / groups);
        d.labels.forEach((lab, i) => {
            let base = 0;
            d.series.forEach((s, si) => {
                const v = s.values[i];
                if (v === null || v === undefined) {
                    return;
                }
                const x = L + step * i + step * 0.14 + (stacked ? 0 : bw * si);
                const y0 = stacked ? y(base + Math.max(0, v)) : y(Math.max(0, v));
                const hgt = stacked ? y(base) - y0 : T + ph - y0;
                parts.push(
                    <rect
                        key={`b${i}-${si}`}
                        x={x}
                        y={y0}
                        width={stacked ? step * 0.72 : bw}
                        height={Math.max(0, hgt)}
                        rx={3}
                        className={"rbc-bar" + (clickable ? " rbc-clickable" : "")}
                        style={{ fill: color(palette, si) }}
                        onClick={click(lab)}
                    >
                        <title>{tipText(d, lab, s.name, v)}</title>
                    </rect>
                );
                if (showValues && n <= 20 && !stacked) {
                    parts.push(
                        <text
                            key={`bv${i}-${si}`}
                            x={x + bw / 2}
                            y={y0 - 4}
                            className="rbc-value-text"
                            textAnchor="middle"
                        >
                            {fmt(v)}
                        </text>
                    );
                }
                base += Math.max(0, v);
            });
            if (showValues && stacked && n <= 20) {
                parts.push(
                    <text
                        key={`sv${i}`}
                        x={L + step * i + step / 2}
                        y={y(base) - 4}
                        className="rbc-value-text"
                        textAnchor="middle"
                    >
                        {fmt(base)}
                    </text>
                );
            }
        });
    }
    parts.push(<line key="axis" x1={L} x2={W - R} y1={T + ph} y2={T + ph} className="rbc-axis" />);

    return (
        <Fragment>
            <svg viewBox={`0 0 ${W} ${H}`} className="rbc-svg" role="img" aria-label={d.title || ""}>
                {parts}
            </svg>
            {p.showLegend && <Legend d={d} palette={palette} />}
        </Fragment>
    );
}

/** Horizontal bars. */
function BarChart(p: ChartProps): ReactElement {
    const { data: d, palette, showValues } = p;
    const n = d.labels.length;
    const rowH = 26;
    const L = 150;
    const R = 56;
    const W = 640;
    const T = 6;
    const H = T * 2 + n * rowH * Math.max(1, Math.min(d.series.length, 3) * 0.75);
    const max = niceMax(maxValue(d, false));
    const pw = W - L - R;
    const band = (H - T * 2) / Math.max(n, 1);
    const bh = Math.max(4, (band * 0.7) / Math.max(1, d.series.length));
    const clickable = !!p.onPointClick;
    const parts: ReactNode[] = [];
    d.labels.forEach((lab, i) => {
        const y0 = T + band * i;
        parts.push(
            <text key={"t" + i} x={L - 8} y={y0 + band / 2 + 4} className="rbc-axis-text" textAnchor="end">
                {short(lab, 22)}
            </text>
        );
        d.series.forEach((s, si) => {
            const v = s.values[i];
            if (v === null || v === undefined) {
                return;
            }
            const w = (pw * Math.max(0, v)) / max;
            const yy = y0 + band * 0.15 + bh * si;
            parts.push(
                <rect
                    key={`r${i}-${si}`}
                    x={L}
                    y={yy}
                    width={w}
                    height={bh}
                    rx={3}
                    className={"rbc-bar" + (clickable ? " rbc-clickable" : "")}
                    style={{ fill: color(palette, si) }}
                    onClick={clickable ? () => p.onPointClick!(lab) : undefined}
                >
                    <title>{tipText(d, lab, s.name, v)}</title>
                </rect>
            );
            if (showValues) {
                parts.push(
                    <text
                        key={`v${i}-${si}`}
                        x={L + w + 4}
                        y={yy + bh / 2 + 4}
                        className="rbc-value-text"
                        textAnchor="start"
                    >
                        {fmt(v)}
                    </text>
                );
            }
        });
    });
    parts.push(<line key="axis" x1={L} x2={L} y1={T} y2={H - T} className="rbc-axis" />);
    return (
        <Fragment>
            <svg viewBox={`0 0 ${W} ${H}`} className="rbc-svg" role="img" aria-label={d.title || ""}>
                {parts}
            </svg>
            {p.showLegend && <Legend d={d} palette={palette} />}
        </Fragment>
    );
}

/** Pie and donut, with a legend table (name, share bar, value and percentage). */
function PieChart(p: ChartProps & { donut: boolean }): ReactElement {
    const { data: d, palette, donut } = p;
    const vals = d.series.length ? d.series[0].values : [];
    let sum = 0;
    vals.forEach(v => (sum += Math.max(0, v ?? 0)));
    const S = 220;
    const cx = S / 2;
    const cy = S / 2;
    const r = S / 2 - 6;
    const ri = donut ? r * 0.58 : 0;
    const clickable = !!p.onPointClick;
    const parts: ReactNode[] = [];
    let a0 = -Math.PI / 2;
    if (sum <= 0) {
        parts.push(<circle key="empty" cx={cx} cy={cy} r={r} className="rbc-gridline" fill="none" />);
    }
    vals.forEach((raw, i) => {
        const v = Math.max(0, raw ?? 0);
        if (!v) {
            return;
        }
        const label = d.labels[i];
        const c = color(palette, i);
        const tip = `${label}: ${full(v)} (${Math.round((v * 100) / sum)}%)`;
        const onClick = clickable ? () => p.onPointClick!(label) : undefined;
        const cls = "rbc-slice" + (clickable ? " rbc-clickable" : "");
        if (v === sum) {
            parts.push(
                <circle
                    key={"s" + i}
                    cx={cx}
                    cy={cy}
                    r={donut ? (r + ri) / 2 : r / 2}
                    fill="none"
                    className={cls}
                    style={{ stroke: c, strokeWidth: donut ? r - ri : r }}
                    onClick={onClick}
                >
                    <title>{tip}</title>
                </circle>
            );
        } else {
            const a1 = a0 + (2 * Math.PI * v) / sum;
            const large = a1 - a0 > Math.PI ? 1 : 0;
            const x0 = cx + r * Math.cos(a0);
            const y0 = cy + r * Math.sin(a0);
            const x1 = cx + r * Math.cos(a1);
            const y1 = cy + r * Math.sin(a1);
            let dd = `M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1}`;
            if (donut) {
                const xi1 = cx + ri * Math.cos(a1);
                const yi1 = cy + ri * Math.sin(a1);
                const xi0 = cx + ri * Math.cos(a0);
                const yi0 = cy + ri * Math.sin(a0);
                dd += ` L${xi1},${yi1} A${ri},${ri} 0 ${large} 0 ${xi0},${yi0} Z`;
            } else {
                dd += ` L${cx},${cy} Z`;
            }
            parts.push(
                <path key={"s" + i} d={dd} className={cls} style={{ fill: c }} onClick={onClick}>
                    <title>{tip}</title>
                </path>
            );
            a0 = a1;
        }
    });
    if (donut) {
        parts.push(
            <text key="dt" x={cx} y={cy + 4} className="rbc-donut-total" textAnchor="middle">
                {fmt(sum)}
            </text>
        );
        parts.push(
            <text key="dl" x={cx} y={cy + 24} className="rbc-donut-label" textAnchor="middle">
                {short(d.measureLabel || p.texts.total, 22)}
            </text>
        );
    }
    return (
        <div className="rbc-pie-wrap">
            <svg viewBox={`0 0 ${S} ${S}`} className="rbc-svg rbc-pie" role="img" aria-label={d.title || ""}>
                {parts}
            </svg>
            {p.showLegend && (
                <div className="rbc-legend-table">
                    {d.labels.map((lab, i) => {
                        const v = Math.max(0, vals[i] ?? 0);
                        const pc = sum ? (v * 100) / sum : 0;
                        return (
                            <div
                                className={"rbc-lt-row" + (clickable ? " rbc-clickable" : "")}
                                key={i}
                                onClick={clickable ? () => p.onPointClick!(lab) : undefined}
                            >
                                <span className="rbc-lt-name" title={lab}>
                                    <span className="rbc-swatch" style={swatch(color(palette, i))} />
                                    <span className="rbc-lt-label">{lab}</span>
                                </span>
                                <span className="rbc-lt-track">
                                    <span
                                        className="rbc-lt-fill"
                                        style={{
                                            ...swatch(color(palette, i)),
                                            width: Math.max(pc > 0 ? 1 : 0, Math.round(pc)) + "%"
                                        }}
                                    />
                                </span>
                                <span className="rbc-lt-val">
                                    <strong>{full(vals[i] ?? null)}</strong>
                                    <span className="rbc-lt-share"> · {Math.round(pc)}%</span>
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function Kpi({ data: d, texts }: ChartProps): ReactElement {
    let v = d.total;
    if ((v === null || v === undefined) && d.series.length && d.series[0].values.length) {
        v = d.series[0].values[0];
    }
    return (
        <div className="rbc-kpi">
            <div className="rbc-kpi-value">{full(v ?? null)}</div>
            <div className="rbc-kpi-label">{d.measureLabel || texts.total}</div>
        </div>
    );
}

export function DataTable({
    data,
    texts,
    showTotal
}: {
    data: ChartData;
    texts: ChartTexts;
    showTotal: boolean;
}): ReactElement {
    const t = toTable(data, texts.total);
    return (
        <div className="rbc-table-wrap">
            <table className="rbc-table">
                <thead>
                    <tr>
                        {t.columns.map((c, i) => (
                            <th key={i}>{c}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {t.rows.map((r, ri) => (
                        <tr key={ri}>
                            {r.map((c, ci) => (
                                <td key={ci} className={typeof c === "number" ? "rbc-num" : undefined}>
                                    {typeof c === "number" ? full(c) : c === null || c === undefined ? "–" : String(c)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
                {showTotal && data.total !== null && data.total !== undefined && t.columns.length > 1 && (
                    <tfoot>
                        <tr className="rbc-total-row">
                            <td>{texts.total}</td>
                            {t.columns.slice(2).map((_, i) => (
                                <td key={i} />
                            ))}
                            <td className="rbc-num">{full(data.total)}</td>
                        </tr>
                    </tfoot>
                )}
            </table>
        </div>
    );
}

export function Chart(p: ChartProps): ReactElement {
    switch (p.type) {
        case "kpi":
            return <Kpi {...p} />;
        case "bar":
            return <BarChart {...p} />;
        case "pie":
            return <PieChart {...p} donut={false} />;
        case "donut":
            return <PieChart {...p} donut />;
        case "table":
        case "matrix":
            return <DataTable data={p.data} texts={p.texts} showTotal={!!p.data.showTotal} />;
        default:
            return <XYChart {...p} />;
    }
}
