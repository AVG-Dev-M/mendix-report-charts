import { ReportChartPreviewProps } from "../typings/ReportChartProps";

type Properties = PropertyGroup[];

type PropertyGroup = {
    caption: string;
    propertyGroups?: PropertyGroup[];
    properties?: Property[];
};

type Property = {
    key: string;
    caption: string;
    description?: string;
    objectHeaders?: string[];
    objects?: ObjectProperties[];
    properties?: Properties[];
};

type ObjectProperties = {
    properties: PropertyGroup[];
    captions?: string[];
};

export type Problem = {
    property?: string;
    severity?: "error" | "warning" | "deprecation";
    message: string;
    studioMessage?: string;
    url?: string;
    studioUrl?: string;
};

function hide(props: Properties, keys: string[]): void {
    const walk = (groups: PropertyGroup[]): void => {
        groups.forEach(g => {
            if (g.properties) {
                g.properties = g.properties.filter(p => keys.indexOf(p.key) < 0);
            }
            if (g.propertyGroups) {
                walk(g.propertyGroups);
            }
        });
    };
    walk(props);
}

/** Shows only the settings that apply to the chosen data mode and chart type. */
export function getProperties(values: ReportChartPreviewProps, defaultProperties: Properties): Properties {
    if (values.dataMode === "json") {
        hide(defaultProperties, [
            "dataSource",
            "groupBy",
            "dateBucket",
            "seriesBy",
            "aggregation",
            "valueAttribute",
            "maxRows",
            "sortMode",
            "topN",
            "showOthers",
            "onClick",
            "measureLabel"
        ]);
    } else {
        hide(defaultProperties, ["jsonSource", "jsonAttribute"]);
        if (values.aggregation === "count") {
            hide(defaultProperties, ["valueAttribute"]);
        }
        if (values.chartType === "kpi") {
            hide(defaultProperties, ["groupBy", "dateBucket", "seriesBy", "sortMode", "topN", "showOthers", "onClick"]);
        }
        if (values.chartType === "pie" || values.chartType === "donut") {
            hide(defaultProperties, ["seriesBy"]);
        }
        if ((values.topN ?? 0) <= 0) {
            hide(defaultProperties, ["showOthers"]);
        }
    }
    if (values.chartType === "kpi" || values.chartType === "table") {
        hide(defaultProperties, ["showValues", "showLegend", "height", "colors", "showPngExport"]);
    }
    if (values.chartType === "kpi") {
        hide(defaultProperties, ["showTableToggle", "showCsvExport", "fileName"]);
    }
    return defaultProperties;
}

export function check(values: ReportChartPreviewProps): Problem[] {
    const errors: Problem[] = [];
    if (values.dataMode === "json") {
        if (!values.jsonSource) {
            errors.push({ property: "jsonSource", message: "Choose a JSON source." });
        } else if (!values.jsonAttribute) {
            errors.push({ property: "jsonAttribute", message: "Choose the attribute that holds the JSON." });
        }
        return errors;
    }
    if (!values.dataSource) {
        errors.push({ property: "dataSource", message: "Choose a data source." });
        return errors;
    }
    if (values.aggregation !== "count" && !values.valueAttribute) {
        errors.push({
            property: "valueAttribute",
            message: "Sum, Average, Minimum and Maximum need a Value attribute."
        });
    }
    if (values.chartType !== "kpi" && !values.groupBy) {
        errors.push({
            property: "groupBy",
            severity: "warning",
            message:
                "Without Group by the chart shows a single total. Use the KPI card for that, or choose a Group by attribute."
        });
    }
    if (values.maxRows !== null && values.maxRows < 1) {
        errors.push({ property: "maxRows", message: "Maximum rows must be 1 or more." });
    }
    if (values.topN !== null && values.topN < 0) {
        errors.push({ property: "topN", message: "Top N can't be negative." });
    }
    if (values.height !== null && values.height < 120) {
        errors.push({ property: "height", message: "Height must be at least 120 pixels." });
    }
    return errors;
}
