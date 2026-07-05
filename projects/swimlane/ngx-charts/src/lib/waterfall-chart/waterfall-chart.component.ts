import {
  AfterViewChecked,
  ChangeDetectionStrategy,
  Component,
  ContentChild,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  TemplateRef,
  ViewChild,
  ViewEncapsulation
} from '@angular/core';
import { scaleBand, scaleLinear } from 'd3-scale';

import { BaseChartComponent } from '../common/base-chart.component';
import { ColorHelper } from '../common/color.helper';
import { calculateViewDimensions } from '../common/view-dimensions.helper';
import { DataItem } from '../models/chart-data.model';
import { LegendOptions, LegendPosition } from '../common/types/legend.model';
import { ScaleType } from '../common/types/scale-type.enum';
import { ViewDimensions } from '../common/types/view-dimension.interface';

import { WaterfallBarType } from './types/waterfall-bar-type.enum';
import { WaterfallBar } from './types/waterfall-bar.model';

/**
 * Waterfall chart — a vertical bar chart that visualizes how an initial value is
 * changed by a sequence of positive/negative deltas, showing a running cumulative
 * total.
 *
 * Accessibility model (equal in weight to the rendering model):
 *  - Every bar path receives a descriptive `aria-label` conveying category label,
 *    category (increase/decrease/total), delta, and running total — the same
 *    information sighted users get from color/height.
 *  - Bars are keyboard-navigable with a roving `tabindex` implemented on the SVG
 *    root: ArrowLeft/ArrowRight move focus between bars, Home/End jump to the
 *    ends, Enter/Space fire `select`. Focus is visible via a CSS outline.
 *  - `showTable` renders a visually-hidden but SR-accessible `<table>` fallback
 *    (using the sr-only clip pattern, not display:none) and links it to the SVG
 *    via `aria-describedby`, so screen-reader users can walk the underlying data.
 *  - `description` provides a plain-text summary consumed via the same
 *    `aria-describedby` association.
 */
@Component({
  selector: 'ngx-charts-waterfall-chart',
  template: `
    <ngx-charts-chart
      [view]="[width, height]"
      [showLegend]="legend"
      [legendOptions]="legendOptions"
      [activeEntries]="activeEntries"
      [animations]="animations"
      (legendLabelClick)="onClick($event)"
      (legendLabelActivate)="onActivate($event, true)"
      (legendLabelDeactivate)="onDeactivate($event, true)"
    >
      <svg:g
        #chartRoot
        [attr.transform]="transform"
        class="waterfall-chart chart"
        role="group"
        [attr.aria-label]="chartAriaLabel"
        [attr.aria-describedby]="describedById"
        tabindex="0"
        (keydown)="onKeydown($event)"
      >
        <svg:g
          ngx-charts-x-axis
          *ngIf="xAxis"
          [xScale]="xScale"
          [dims]="dims"
          [showGridLines]="showGridLines"
          [showLabel]="showXAxisLabel"
          [labelText]="xAxisLabel"
          [trimTicks]="trimXAxisTicks"
          [rotateTicks]="rotateXAxisTicks"
          [maxTickLength]="maxXAxisTickLength"
          [tickFormatting]="xAxisTickFormatting"
          [ticks]="xAxisTicks"
          [wrapTicks]="wrapTicks"
          (dimensionsChanged)="updateXAxisHeight($event)"
        ></svg:g>
        <svg:g
          ngx-charts-y-axis
          *ngIf="yAxis"
          [yScale]="yScale"
          [dims]="dims"
          [showGridLines]="showGridLines"
          [showLabel]="showYAxisLabel"
          [labelText]="yAxisLabel"
          [trimTicks]="trimYAxisTicks"
          [maxTickLength]="maxYAxisTickLength"
          [tickFormatting]="yAxisTickFormatting"
          [ticks]="yAxisTicks"
          [wrapTicks]="wrapTicks"
          (dimensionsChanged)="updateYAxisWidth($event)"
        ></svg:g>
        <svg:g
          ngx-charts-waterfall-series
          [xScale]="xScale"
          [yScale]="yScale"
          [colors]="colors"
          [series]="results"
          [dims]="dims"
          [gradient]="gradient"
          [tooltipDisabled]="tooltipDisabled"
          [tooltipTemplate]="tooltipTemplate"
          [activeEntries]="activeEntries"
          [roundEdges]="roundEdges"
          [animations]="animations"
          [showConnectors]="showConnectors"
          [totals]="totals"
          [dataLabelFormatting]="dataLabelFormatting"
          (activate)="onActivate($event)"
          (deactivate)="onDeactivate($event)"
          (select)="onClick($event)"
          (barsComputed)="onBarsComputed($event)"
        ></svg:g>
      </svg:g>
    </ngx-charts-chart>

    <!--
      Screen-reader-only data table + description. Rendered outside the SVG so
      HTML table semantics survive; kept off-screen via the sr-only clip pattern
      so assistive tech still enumerates it.
    -->
    <div class="waterfall-sr-only" [attr.id]="describedById" *ngIf="showTable || description">
      <p *ngIf="description">{{ description }}</p>
      <table *ngIf="showTable">
        <caption>
          {{
            tableCaption
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">Label</th>
            <th scope="col">Category</th>
            <th scope="col">Delta</th>
            <th scope="col">Running total</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let bar of bars; trackBy: trackByLabel">
            <th scope="row">{{ bar.formattedLabel }}</th>
            <td>{{ bar.barType }}</td>
            <td>{{ formatValue(bar.value) }}</td>
            <td>{{ formatValue(bar.cumulative) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./waterfall-chart.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: false
})
export class WaterfallChartComponent extends BaseChartComponent implements AfterViewChecked {
  @Input() legend = false;
  @Input() legendTitle: string = 'Legend';
  @Input() legendPosition: LegendPosition = LegendPosition.Right;
  @Input() xAxis;
  @Input() yAxis;
  @Input() showXAxisLabel: boolean;
  @Input() showYAxisLabel: boolean;
  @Input() xAxisLabel: string;
  @Input() yAxisLabel: string;
  @Input() tooltipDisabled: boolean = false;
  @Input() gradient: boolean;
  @Input() showGridLines: boolean = true;
  @Input() activeEntries: any[] = [];
  @Input() trimXAxisTicks: boolean = true;
  @Input() trimYAxisTicks: boolean = true;
  @Input() rotateXAxisTicks: boolean = true;
  @Input() maxXAxisTickLength: number = 16;
  @Input() maxYAxisTickLength: number = 16;
  @Input() xAxisTickFormatting: any;
  @Input() yAxisTickFormatting: any;
  @Input() xAxisTicks: any[];
  @Input() yAxisTicks: any[];
  @Input() barPadding = 8;
  @Input() roundDomains: boolean = false;
  @Input() roundEdges: boolean = true;
  @Input() yScaleMax: number;
  @Input() yScaleMin: number;
  @Input() showDataLabel: boolean = false;
  @Input() dataLabelFormatting: any;
  @Input() wrapTicks = false;

  /** Labels (by `name`/`label`) that should be rendered as anchored total bars. */
  @Input() totals: string[] = [];

  /** Draw dashed connector lines between consecutive bars. */
  @Input() showConnectors: boolean = true;

  /** Render the visually-hidden screen-reader data table fallback. */
  @Input() showTable: boolean = true;

  /** Optional plain-text description associated to the chart via aria-describedby. */
  @Input() description: string = '';

  /** Optional caption used for the SR-only data table. */
  @Input() tableCaption: string = 'Waterfall chart data table';

  @Output() activate: EventEmitter<any> = new EventEmitter();
  @Output() deactivate: EventEmitter<any> = new EventEmitter();

  @ContentChild('tooltipTemplate') tooltipTemplate: TemplateRef<any>;
  @ViewChild('chartRoot', { static: false }) chartRoot: ElementRef<SVGGElement>;

  dims: ViewDimensions;
  xScale: any;
  yScale: any;
  xDomain: string[];
  yDomain: [number, number];
  transform: string;
  colors: ColorHelper;
  margin: number[] = [10, 20, 10, 20];
  xAxisHeight: number = 0;
  yAxisWidth: number = 0;
  legendOptions: LegendOptions;
  bars: WaterfallBar[] = [];
  focusedBarIndex: number = -1;
  chartAriaLabel = 'Waterfall chart';
  private _describedById: string;

  // Ordinal domain used by both the color helper and the legend so the three
  // waterfall categories map onto three fixed scheme colors.
  private readonly barCategories: string[] = [
    WaterfallBarType.Increase,
    WaterfallBarType.Decrease,
    WaterfallBarType.Total
  ];

  get describedById(): string {
    if (!this._describedById) {
      // A stable id per instance so aria-describedby resolves to our SR block.
      this._describedById = `waterfall-desc-${Math.floor(Math.random() * 1e9).toString(36)}`;
    }
    return this._describedById;
  }

  ngOnChanges(): void {
    this.update();
  }

  update(): void {
    super.update();
    this.margin = [10, 20, 10, 20];

    this.dims = calculateViewDimensions({
      width: this.width,
      height: this.height,
      margins: this.margin,
      showXAxis: this.xAxis,
      showYAxis: this.yAxis,
      xAxisHeight: this.xAxisHeight,
      yAxisWidth: this.yAxisWidth,
      showXLabel: this.showXAxisLabel,
      showYLabel: this.showYAxisLabel,
      showLegend: this.legend,
      legendType: ScaleType.Ordinal,
      legendPosition: this.legendPosition
    });

    this.formatDates();

    this.xDomain = this.getXDomain();
    this.yDomain = this.getYDomain();
    this.xScale = this.getXScale();
    this.yScale = this.getYScale();

    this.setColors();
    this.legendOptions = this.getLegendOptions();

    this.transform = `translate(${this.dims.xOffset} , ${this.margin[0]})`;
  }

  ngAfterViewChecked(): void {
    // Keep the focused bar's tabindex up to date after series re-renders so
    // arrow-key navigation always lands on a real path.node.
    this.syncRovingTabindex();
  }

  getXDomain(): string[] {
    return this.results.map(d => String(d.label ?? d.name));
  }

  /**
   * Y-domain must span the FULL running-total path, not just raw values — a
   * series like [10, -20, 5] never has -20 as a raw value but the running total
   * hits -10 and would clip a naive domain.
   */
  getYDomain(): [number, number] {
    const totalSet = new Set((this.totals || []).map(String));
    let running = 0;
    let min = 0;
    let max = 0;
    for (const d of this.results) {
      const label = String(d.label ?? d.name);
      if (totalSet.has(label)) {
        // Total bars anchor to 0 and reach `running` — already covered.
        min = Math.min(min, 0, running);
        max = Math.max(max, 0, running);
      } else {
        const next = running + (d.value ?? 0);
        min = Math.min(min, running, next);
        max = Math.max(max, running, next);
        running = next;
      }
    }
    if (this.yScaleMin !== undefined && this.yScaleMin !== null) {
      min = Math.min(min, this.yScaleMin);
    }
    if (this.yScaleMax !== undefined && this.yScaleMax !== null) {
      max = Math.max(max, this.yScaleMax);
    }
    if (this.yAxisTicks && !this.yAxisTicks.some(isNaN)) {
      min = Math.min(min, ...this.yAxisTicks);
      max = Math.max(max, ...this.yAxisTicks);
    }
    if (min === max) {
      max = min + 1;
    }
    return [min, max];
  }

  getXScale(): any {
    const spacing = this.xDomain.length / (this.dims.width / this.barPadding + 1);
    return scaleBand().range([0, this.dims.width]).paddingInner(spacing).domain(this.xDomain);
  }

  getYScale(): any {
    const scale = scaleLinear().range([this.dims.height, 0]).domain(this.yDomain);
    return this.roundDomains ? scale.nice() : scale;
  }

  setColors(): void {
    // Ordinal by design: Increase / Decrease / Total map to three distinct
    // scheme colors so classification is driven through theming, never hex.
    this.colors = new ColorHelper(this.scheme, ScaleType.Ordinal, this.barCategories, this.customColors);
  }

  getLegendOptions(): LegendOptions {
    return {
      scaleType: ScaleType.Ordinal as any,
      colors: this.colors,
      domain: this.barCategories,
      title: this.legendTitle,
      position: this.legendPosition
    };
  }

  updateYAxisWidth({ width }): void {
    this.yAxisWidth = width;
    this.update();
  }

  updateXAxisHeight({ height }): void {
    this.xAxisHeight = height;
    this.update();
  }

  onBarsComputed(bars: WaterfallBar[]): void {
    this.bars = bars;
    if (this.focusedBarIndex >= this.bars.length) {
      this.focusedBarIndex = this.bars.length - 1;
    }
  }

  onClick(data: DataItem | string): void {
    this.select.emit(data);
  }

  onActivate(item, fromLegend = false): void {
    const match = this.results.find(d => (fromLegend ? d.label === item.name : d.name === item.name));
    if (!match) return;
    if (this.activeEntries.some(d => d.name === match.name && d.value === match.value)) return;
    this.activeEntries = [match, ...this.activeEntries];
    this.activate.emit({ value: match, entries: this.activeEntries });
  }

  onDeactivate(item, fromLegend = false): void {
    const match = this.results.find(d => (fromLegend ? d.label === item.name : d.name === item.name));
    if (!match) return;
    this.activeEntries = this.activeEntries.filter(d => !(d.name === match.name && d.value === match.value));
    this.deactivate.emit({ value: match, entries: this.activeEntries });
  }

  /**
   * Roving-tabindex keyboard model — ArrowLeft/ArrowRight walk the bars,
   * Home/End jump to the ends, Enter/Space fire select on the focused bar.
   */
  onKeydown(event: KeyboardEvent): void {
    if (!this.bars.length) return;
    let handled = true;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        this.focusedBarIndex = Math.min(this.bars.length - 1, Math.max(0, this.focusedBarIndex) + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        this.focusedBarIndex = Math.max(0, Math.max(0, this.focusedBarIndex) - 1);
        break;
      case 'Home':
        this.focusedBarIndex = 0;
        break;
      case 'End':
        this.focusedBarIndex = this.bars.length - 1;
        break;
      case 'Enter':
      case ' ':
        if (this.focusedBarIndex >= 0 && this.focusedBarIndex < this.bars.length) {
          this.select.emit(this.bars[this.focusedBarIndex].data);
        }
        break;
      default:
        handled = false;
    }
    if (handled) {
      event.preventDefault();
      this.syncRovingTabindex(true);
    }
  }

  /**
   * Apply tabindex="0" to the focused bar and tabindex="-1" to the rest so a
   * screen reader / keyboard user tabs into exactly one bar at a time. Called
   * after render and after each arrow-key move.
   */
  private syncRovingTabindex(focus: boolean = false): void {
    const root = this.chartRoot?.nativeElement;
    if (!root) return;
    const paths = root.querySelectorAll<SVGPathElement>('path.bar');
    if (!paths.length) return;
    const activeIndex = this.focusedBarIndex < 0 ? 0 : Math.min(this.focusedBarIndex, paths.length - 1);
    paths.forEach((p, i) => {
      p.setAttribute('tabindex', i === activeIndex ? '0' : '-1');
    });
    if (focus) {
      (paths[activeIndex] as any)?.focus?.();
    }
  }

  formatValue(v: number): string {
    return this.dataLabelFormatting ? this.dataLabelFormatting(v) : v.toLocaleString();
  }

  trackByLabel(index: number, bar: WaterfallBar): string {
    return bar.label;
  }
}
