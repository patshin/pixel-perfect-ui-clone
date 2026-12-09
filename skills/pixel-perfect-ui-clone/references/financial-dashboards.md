# Chinese financial dashboards

Read when the reference contains enterprise risk indicators, dense Chinese tables or financial charts. Reproduce the reference's information hierarchy, labels, units and visual form. The following are implementation and correctness checks, not permission to add missing features, explanatory copy, decoration, drilldowns or a new chart design.

## Preserve business meaning while matching appearance

Before editing an existing project, identify its data source, displayed scope, reporting date, member-company/group distinction, metric definitions, filtering, sorting, permissions and navigation. Preserve existing API contracts and calculation logic. If the screenshot and application disagree, record the specific conflict; do not silently alter real data or remove working actions to improve pixels.

For a new demo, transcribe visible labels and values exactly into structured local data. A screenshot cannot reveal every hidden data point, tooltip value or business rule. Distinguish observed values, inferred behavior and unavailable information in implementation evidence. Do not fabricate unseen series or financial claims and present them as recovered data. Keep this implementation explanation out of the product UI unless the user needs a meaningful missing-data state.

## Chinese typography and dense tables

Use a real semantic `table` with `thead`, `tbody`, `th`, `td`, and the required `rowspan`/`colspan`. Preserve grouped headers, column order, row height, border placement, alignment and emphasis. Use ordinary DOM text for titles, values and labels; never screenshot a table, a KPI block or an entire chart.

Check locally available Chinese fonts and the reference's actual glyph proportions. Record fallback-font limitations. Do not download fonts or send Chinese text to external OCR/font services without authorization. Match number spacing and line breaks; use tabular digits only when consistent with the reference. Right-align numeric columns where the reference does so, and preserve parentheses, signs, decimal precision, percent symbols and full-width punctuation.

Fix column constraints before reducing the font. Long company names must wrap or truncate in the way shown; necessary full text must remain accessible. Frozen headers/columns, sorting and pagination must be real when present. At narrow viewports, permit intentional scrolling inside a table container if needed to preserve information; do not hide columns or force the entire document to overflow. Do not invent sticky behavior absent from both reference and existing application.

## Indicators, units and comparisons

Keep value, unit, period and comparison basis together in the data model, even when the reference places the unit in a shared heading. Preserve the displayed unit exactly, including `亿` versus `亿元` and parentheses. Never combine a value in yuan with a label in hundreds of millions or recompute rounded displayed subtotals as though they were source data.

When present, implement all four comparison bases correctly:

| Comparison | Required distinction |
| --- | --- |
| Own history | Previous period / year-end / selected historical baseline |
| Same period | Same reporting period in the prior year, with comparable scope |
| Target / forecast | Actual versus target or forecast, without relabeling one as the other |
| Market / peer | Exact peer/benchmark and period shown, not an invented market average |

These checks do not authorize adding four comparisons to a reference that does not contain them. A change from 1.20% to 1.35% is **+0.15 percentage points**, or **+12.5% relative change**; label the operation the reference and business contract require. Distinguish amount changes, rate changes and basis points. Do not treat every increase as good or every decrease as bad; use the reference's color semantics and metric meaning.

Keep `null`, unavailable, not applicable and numeric zero distinct. A missing denominator is not a zero rate. Preserve the observed missing-value marker and existing aggregation rules. Do not silently convert missing data to zero for cleaner charts or totals.

## Real, data-driven charts

Prefer the existing chart stack when modifying a project. For standalone output, data-driven SVG is suitable for precise editable axes, bars, lines, markers and labels. Existing data-driven Canvas rendering may remain when appropriate; it must not be a raster copy of the reference. Retain real underlying series and accessible values. Do not substitute a hand-drawn visual path with invented data for a functioning chart.

Match plotting bounds, axis domain, tick count, tick labels, baseline, gridlines, bar width/gap, line width, marker size, legend and clipping. Do not let a chart library's default padding or theme change the measured composition. A visible 2023/2024/2025 + current-year monthly sequence must retain that exact period ordering and granularity; do not regularize it into a different time series.

For amount/rate dual-axis charts, bind each series to the correct axis, units and domain. Preserve the reference's amount/rate pairing and legend mapping. Verify that lines, bars and tooltip values all use the same underlying rows. Missing observations remain gaps or the explicitly defined state; they do not become zero-height bars or interpolated values by accident.

## Interaction and acceptance evidence

Exercise the actions that the reference or existing project actually supports. A highlighted filter must change its corresponding rows/series; a date selector must use the selected reporting period; sorting must reorder values, including missing values; pagination must retain the active filters. Where two controls are mutually exclusive or cross-filtered, verify the real state transitions and resulting available choices.

Chart tooltips must identify the correct point, period, series, unit and value. Test hover and touch behavior appropriate to the target viewport. Ensure menus, tooltips and dialogs remain visible above chart/table containers and do not block unrelated actions. Check keyboard focus and accessible names for real controls.

Write business assertions from independently known fixture values or existing specifications, not by copying the implementation's calculation into the test. Cover a meaningful filter or date change, a nonzero value, zero, missing data, amount/rate unit consistency and a chart/table agreement where relevant. A static page may legitimately have no business interaction; document that fact rather than adding controls to satisfy a test.

Final review must inspect the actual render, dense text and numbers at normal size, critical region diffs, geometry, interaction evidence and data assertions. Overall 98% and critical-region 99% pixel targets are separate from correct labels, units, values and behavior. A large matching white background cannot compensate for a wrong key value, missing table column or broken filter. Record unresolved font, photo, unavailable-data or browser limitations explicitly; never lower sensitivity or mask those differences.

## Executable financial coverage

Use exact blueprint facts for every important visible amount, rate, date, unit, column order and missing-value marker. Associate charts and controls with named business checks; keep a mapping from expected inputs to table cells, series/axes, and tooltip values. List local expectation data in `checksDependencies`. Review unassociated visible controls against independent interaction scenarios.

Build local scene variants from authorized project fixtures: longer company names, larger amounts, zero, null, negative values, more/fewer rows and valid filter combinations. Verify source aggregation and rounding rules; do not invent a universal financial formula. If a project defines mutually exclusive filter dimensions with within-dimension multiselect, test both switching dimensions and recalculating the other dimension's available choices. Do not impose this interaction on a different reference/project.

Test checker sensitivity in a disposable copy by changing a decimal/percent symbol, axis binding or filter result. The appropriate exact fact or named check must fail even if the overall image score remains high. Remove the deliberate mutation before final capture. Preserve the complete original match score and independent business status in every report.
