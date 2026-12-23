import { ReactElement } from "react";
import { ReportChartPreviewProps } from "../typings/ReportChartProps";
import { Chart } from "./components/Chart";
import { DEFAULT_PALETTE } from "./lib/format";
import { ChartData } from "./lib/types";

const SAMPLE: ChartData = {
    labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
    series: [{ name: "Sample", values: [12, 19, 9, 24, 17, 28] }],
    total: 109,
    measureLabel: "Sample"
};

/** Studio Pro design mode: a sample chart of the chosen type. */
export function preview(props: ReportChartPreviewProps): ReactElement {
    const palette = (props.colors || "")
        .split(",")
        .map(c => c.trim())
        .filter(Boolean);
    return (
        <div className="rbc-root">
            <div className="rbc-header">
                <div className="rbc-title">
                    {props.title || (props.dataMode === "json" ? "Report Chart (JSON)" : "Report Chart")}
                </div>
            </div>
            <div className={"rbc-chart rbc-type-" + props.chartType}>
                <Chart
                    data={SAMPLE}
                    type={props.chartType}
                    palette={palette.length ? palette : DEFAULT_PALETTE}
                    height={props.height || 300}
                    showValues={props.showValues}
                    showLegend={props.showLegend}
                    texts={{ empty: "No data to show.", others: "Others", blank: "(empty)", total: "Total" }}
                />
            </div>
        </div>
    );
}

export function getPreviewCss(): string {
    return require("./ui/ReportChart.scss");
}
