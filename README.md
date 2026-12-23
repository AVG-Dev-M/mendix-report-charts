# Report Chart

A chart widget for Mendix that works with any entity. Drop it on a page, choose a data source and what to group by, and you have a chart. No JavaScript, no theme changes, no extra modules.

Chart types: KPI card, column, stacked column, bar (horizontal), line, area, pie, donut and table.

## Features

- Groups and aggregates the rows of any data source: Count, Sum, Average, Minimum, Maximum
- Optional second grouping (series), shown as colours and a legend
- Date grouping by day, week, month, quarter or year, with empty periods shown as 0
- Sort by value or label, Top N with an "Others" group
- Values on bars, totals, tooltips
- Data table button, CSV export (opens in Excel, UTF-8 safe) and PNG export
- On click action with an object of the clicked group, for drill-down pages
- JSON mode to draw results computed on the server (used by the Report Builder module)
- Colours from the widget setting, from CSS variables, or the built-in palette; works in dark themes
- Every text can be translated

## Requirements

- Mendix Studio Pro 10.24 or later (tested on 10.24 and 11.x)
- Web pages (native mobile is not supported)

## Quick start

1. Add **Report Chart** to a page. It does not need a data view around it.
2. **Data source**: choose an entity (database), a microflow or a nanoflow.
3. **Group by**: choose an attribute, for example `Status`.
4. Run the app. You see one column per status with the number of rows.

Common settings:

| You want | Settings |
|---|---|
| Orders per month | Group by `OrderDate`, Date bucket `Month`, Chart type `Line` |
| Revenue per customer, top 10 | Group by customer name, Measure `Sum`, Value `Amount`, Top N `10` |
| Tickets per status and priority | Group by `Status`, Series `Priority`, Chart type `Stacked column` |
| Open tickets count | Chart type `KPI card`, data source constrained to open tickets |

## Big tables

In Data source mode the widget loads the rows and groups them in the browser. That is fine for a few thousand rows. **Maximum rows** (default 10,000) caps the load and shows a warning when there are more.

For larger tables, group on the server and let the widget draw the result:

- Create a **view entity** (OQL) such as `SELECT Status, COUNT(*) AS Total FROM Shop.Order GROUP BY Status`.
- Use it as the data source, Group by `Status`, Measure `Sum`, Value `Total`.

## Drill-down

Set **On click** to a microflow or nanoflow with a parameter of the data source entity. It receives one object of the clicked group. Read the group attribute from it and open a page filtered on that value.

## Colours and theme

Set **Colours** to a comma-separated list, or define CSS variables in your theme:

```scss
.rbc-root {
    --rbc-c0: #2563eb; // first series
    --rbc-c1: #16a34a;
    // ... up to --rbc-c9
    --rbc-muted: #6b7280;      // axis and secondary text
    --rbc-grid: rgba(127, 127, 127, 0.22);
    --rbc-table-head: #f8fafc;
}
```

## JSON mode

Set **Data mode** to JSON, choose a **JSON source** (any data source; the first object is used) and the **JSON attribute**. The format:

```json
{
  "title": "Orders by status",
  "chartType": "Column",
  "labels": ["Open", "Closed"],
  "series": [{ "name": "Count", "values": [12, 30] }],
  "total": 42,
  "measureLabel": "Orders",
  "showValues": true,
  "showTotal": false,
  "columns": ["Status", "Count"],
  "rows": [["Open", 12], ["Closed", 30]],
  "period": "1 Dec 2026 - 31 Dec 2026",
  "filters": ["Site = HQ"],
  "warning": "",
  "error": "",
  "generatedAt": "2026-12-22 10:00"
}
```

Only `labels` and `series` are required. `chartType` accepts `KPI`, `Column`, `StackedColumn`, `Bar`, `Line`, `Area`, `Pie`, `Donut`, `Table` and `Matrix` (any letter case). `columns` and `rows` are used for tables and the CSV export; without them the table is built from labels and series.

## Development

Needs Node.js 20 or 22 (LTS) and npm.

```bash
npm install
npm run build      # builds dist/<version>/reportbuilder.ReportChart.mpk and copies it to the test app
npm run release    # production build
```

## License

Apache License 2.0
