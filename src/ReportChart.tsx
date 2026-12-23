import { ReactElement, RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import classNames from "classnames";
import { ObjectItem, ValueStatus } from "mendix";
import { ReportChartContainerProps } from "../typings/ReportChartProps";
import { Chart, DataTable } from "./components/Chart";
import { aggregate, InputRow } from "./lib/aggregate";
import { DEFAULT_PALETTE, full } from "./lib/format";
import { parseChartJson } from "./lib/json";
import { toTable } from "./lib/table";
import { exportCsv, exportPng } from "./lib/exporting";
import { ChartData, ChartTexts, ChartType, normalizeChartType } from "./lib/types";
import "./ui/ReportChart.scss";

const MEASURE_NAMES: Record<string, string> = {
    count: "Count",
    sum: "Sum",
    average: "Average",
    min: "Minimum",
    max: "Maximum"
};

function text(v: { status: ValueStatus; value?: string } | undefined, fallback: string): string {
    return v && v.status === ValueStatus.Available && v.value ? v.value : fallback;
}

function toNumber(v: unknown): number | null {
    if (v === null || v === undefined) {
        return null;
    }
    if (typeof v === "number") {
        return v;
    }
    const n = Number(String(v)); // Big values
    return isNaN(n) ? null : n;
}

function usePalette(ref: RefObject<HTMLDivElement>, colors: string): string[] {
    const custom = useMemo(
        () =>
            (colors || "")
                .split(",")
                .map(c => c.trim())
                .filter(Boolean),
        [colors]
    );
    const [cssPalette, setCssPalette] = useState<string[]>(DEFAULT_PALETTE);
    useLayoutEffect(() => {
        if (custom.length || !ref.current) {
            return;
        }
        // the theme colours are only known once the element is in the document
        const cs = getComputedStyle(ref.current);
        const fromCss = DEFAULT_PALETTE.map((def, i) => cs.getPropertyValue("--rbc-c" + i).trim() || def);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCssPalette(prev => (prev.join() === fromCss.join() ? prev : fromCss));
    }, [custom, ref]);
    return custom.length ? custom : cssPalette;
}

export function ReportChart(props: ReportChartContainerProps): ReactElement {
    const rootRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<HTMLDivElement>(null);
    const [showTable, setShowTable] = useState(false);
    const palette = usePalette(rootRef, props.colors);

    const texts: ChartTexts = {
        empty: text(props.emptyText, "No data to show."),
        others: text(props.othersText, "Others"),
        blank: text(props.blankText, "(empty)"),
        total: text(props.totalText, "Total")
    };
    const measureLabel = text(props.measureLabel, MEASURE_NAMES[props.aggregation] || "Count");
    const jsonMode = props.dataMode === "json";
    const ds = jsonMode ? props.jsonSource : props.dataSource;

    // load at most maxRows rows (data source mode)
    useEffect(() => {
        if (!jsonMode && props.dataSource && props.maxRows > 0 && props.dataSource.limit !== props.maxRows) {
            props.dataSource.setLimit(props.maxRows);
        }
    }, [jsonMode, props.dataSource, props.maxRows]);

    const { data, itemByLabel } = useMemo((): { data: ChartData; itemByLabel: Map<string, ObjectItem> } => {
        if (jsonMode) {
            const first = props.jsonSource?.items?.[0];
            const raw = first && props.jsonAttribute ? props.jsonAttribute.get(first).value : undefined;
            return { data: parseChartJson(raw), itemByLabel: new Map() };
        }
        const source = props.dataSource;
        if (!source || !source.items) {
            return { data: { labels: [], series: [] }, itemByLabel: new Map() };
        }
        const rows: Array<InputRow<ObjectItem>> = source.items.map(item => {
            const g = props.groupBy ? props.groupBy.get(item) : undefined;
            const s = props.seriesBy ? props.seriesBy.get(item) : undefined;
            const v = props.valueAttribute ? props.valueAttribute.get(item) : undefined;
            return {
                groupRaw: g?.value ?? null,
                groupText: g ? g.displayValue ?? "" : "",
                seriesText: s ? s.displayValue ?? "" : undefined,
                value: props.aggregation === "count" ? 1 : toNumber(v?.value),
                item
            };
        });
        const res = aggregate(rows, {
            hasGroup: !!props.groupBy && props.chartType !== "kpi",
            hasSeries:
                !!props.seriesBy &&
                props.chartType !== "kpi" &&
                props.chartType !== "pie" &&
                props.chartType !== "donut",
            aggregation: props.aggregation === "count" || props.valueAttribute ? props.aggregation : "count",
            bucket: props.dateBucket,
            sort: props.sortMode,
            topN: props.topN,
            showOthers: props.showOthers,
            measureLabel,
            texts
        });
        if (source.hasMoreItems) {
            res.data.warning = `Only the first ${props.maxRows} rows are included. Filter the data source or use a view entity that groups the rows.`;
        }
        return res;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        jsonMode,
        props.jsonSource,
        props.jsonAttribute,
        props.dataSource,
        props.groupBy,
        props.seriesBy,
        props.valueAttribute,
        props.aggregation,
        props.dateBucket,
        props.sortMode,
        props.topN,
        props.showOthers,
        props.chartType,
        measureLabel,
        texts.blank,
        texts.others
    ]);

    const type: ChartType = (jsonMode && normalizeChartType(data.chartType)) || props.chartType;
    const title = text(props.title, jsonMode ? data.title || "" : "");
    const showValues = jsonMode && data.showValues !== undefined ? data.showValues : props.showValues;
    const showTotal = jsonMode && data.showTotal !== undefined ? data.showTotal : props.showTotal;
    const loading = ds?.status === ValueStatus.Loading && !(ds.items && ds.items.length);
    const empty =
        type === "kpi" ? data.total === null || data.total === undefined : !data.labels.length || !data.series.length;

    const canClick = !jsonMode && !!props.onClick;
    const onPointClick = useCallback(
        (label: string) => {
            const item = itemByLabel.get(label);
            if (!item || !props.onClick) {
                return;
            }
            const action = props.onClick.get(item);
            if (action.canExecute && !action.isExecuting) {
                action.execute();
            }
        },
        [itemByLabel, props.onClick]
    );

    const fileName = (props.fileName || "chart").replace(/[\\/:*?"<>|]+/g, "_");
    const tableView = showTable || type === "table" || type === "matrix";
    const canPng = props.showPngExport && !tableView && type !== "kpi";

    return (
        <div
            ref={rootRef}
            className={classNames("rbc-root", props.class)}
            style={props.style}
            tabIndex={props.tabIndex}
        >
            {(title || props.showTableToggle || props.showCsvExport || canPng) && (
                <div className="rbc-header">
                    <div className="rbc-title">{title}</div>
                    {!loading && !empty && !data.error && (
                        <div className="rbc-toolbar">
                            {props.showTableToggle && type !== "table" && type !== "matrix" && type !== "kpi" && (
                                <button
                                    type="button"
                                    className="rbc-btn"
                                    onClick={() => setShowTable(!showTable)}
                                    aria-pressed={showTable}
                                >
                                    {showTable ? "Chart" : "Table"}
                                </button>
                            )}
                            {props.showCsvExport && (
                                <button
                                    type="button"
                                    className="rbc-btn"
                                    onClick={() => exportCsv(toTable(data, texts.total), fileName)}
                                >
                                    CSV
                                </button>
                            )}
                            {canPng && (
                                <button
                                    type="button"
                                    className="rbc-btn"
                                    onClick={() =>
                                        chartRef.current &&
                                        exportPng(
                                            chartRef.current,
                                            fileName,
                                            getComputedStyle(rootRef.current!).backgroundColor || "#ffffff"
                                        )
                                    }
                                >
                                    PNG
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
            {data.period && !data.error && <div className="rbc-sub">{data.period}</div>}
            <div ref={chartRef} className={"rbc-chart rbc-type-" + type}>
                {loading ? (
                    <div className="rbc-loading">
                        <span className="rbc-spinner" />
                    </div>
                ) : data.error ? (
                    <div className="rbc-error">{data.error}</div>
                ) : empty ? (
                    <div className="rbc-empty">{texts.empty}</div>
                ) : tableView ? (
                    <DataTable data={data} texts={texts} showTotal={showTotal} />
                ) : (
                    <Chart
                        data={data}
                        type={type}
                        palette={palette}
                        height={props.height}
                        showValues={showValues}
                        showLegend={props.showLegend}
                        texts={texts}
                        onPointClick={canClick ? onPointClick : undefined}
                    />
                )}
            </div>
            {!loading && !empty && !data.error && showTotal && !tableView && type !== "kpi" && type !== "donut" && (
                <div className="rbc-total">
                    {texts.total}: {full(data.total ?? null)}
                </div>
            )}
            {data.warning && <div className="rbc-warning">{data.warning}</div>}
            {(data.filters?.length || data.generatedAt) && (
                <div className="rbc-foot">
                    <span>{(data.filters || []).join(" · ")}</span>
                    <span>{data.generatedAt || ""}</span>
                </div>
            )}
        </div>
    );
}
