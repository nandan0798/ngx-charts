import {
  Component,
  Input,
  ViewEncapsulation,
  Output,
  EventEmitter,
  ChangeDetectionStrategy,
  ContentChild,
  TemplateRef
} from '@angular/core';
import { scaleBand, scaleLinear } from 'd3-scale';

import { calculateViewDimensions } from '../common/view-dimensions.helper';
import { ColorHelper } from '../common/color.helper';
import { BaseChartComponent } from '../common/base-chart.component';
import { DataItem } from '../models/chart-data.model';
import { formatLabel } from '../common/label.helper';
import { LegendOptions, LegendPosition } from '../common/types/legend.model';
import { ScaleType } from '../common/types/scale-type.enum';
import { ViewDimensions } from '../common/types/view-dimension.interface';
import { WaterfallBarType } from './types/waterfall-chart.enum';
import { WaterfallTableRow } from './types/waterfall-bar.model';
import { id } from '../utils/id';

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
        [attr.transform]="transform"
        class="waterfall-chart chart"
        [attr.aria-describedby]="showTable ? tableId : null"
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
          [dataLabelFormatting]="dataLabelFormatting"
          (activate)="onActivate($event)"
          (deactivate)="onDeactivate($event)"
          (select)="onClick($event)"
        ></svg:g>
      </svg:g>
    </ngx-charts-chart>

    <!-- Visually-hidden, programmatically-associated data table fallback. -->
    <table *ngIf="showTable" [attr.id]="tableId" class="ngx-charts-sr-only">
      <caption>
        {{
          description || 'Waterfall chart data table'
        }}
      </caption>
      <thead>
        <tr>
          <th scope="col">{{ xAxisLabel || 'Category' }}</th>
          <th scope="col">Change</th>
          <th scope="col">Running total</th>
          <th scope="col">Type</th>
        </tr>
      </thead>
      <tbody>
        <tr *ngFor="let row of tableRows">
          <th scope="row">{{ row.label }}</th>
          <td>{{ row.delta }}</td>
          <td>{{ row.cumulative }}</td>
          <td>{{ row.type }}</td>
        </tr>
      </tbody>
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./waterfall-chart.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: false
})
export class WaterfallChartComponent extends BaseChartComponent {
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
  @Input() dataLabelFormatting: any;
  @Input() wrapTicks = false;
  /** Renders a visually-hidden, programmatically-associated data table (issue #1214). */
  @Input() showTable: boolean = false;
  /** Accessible description used as the data table caption / chart description. */
  @Input() description: string;

  @Output() activate: EventEmitter<any> = new EventEmitter();
  @Output() deactivate: EventEmitter<any> = new EventEmitter();

  @ContentChild('tooltipTemplate') tooltipTemplate: TemplateRef<any>;

  dims: ViewDimensions;
  xScale: any;
  yScale: any;
  xDomain: any;
  yDomain: any;
  transform: string;
  colors: ColorHelper;
  margin: number[] = [10, 20, 10, 20];
  xAxisHeight: number = 0;
  yAxisWidth: number = 0;
  legendOptions: LegendOptions;
  tableRows: WaterfallTableRow[] = [];
  tableId: string = 'waterfall-table-' + id();

  // Waterfall bars are always driven by an ordinal scheme over the three
  // semantic categories so the legend reflects them rather than one entry per bar.
  colorDomain: string[] = [WaterfallBarType.Increase, WaterfallBarType.Decrease, WaterfallBarType.Total];

  ngOnChanges(): void {
    this.update();
  }

  update(): void {
    super.update();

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

    this.xScale = this.getXScale();
    this.yScale = this.getYScale();

    this.setColors();
    this.legendOptions = this.getLegendOptions();
    this.updateTableRows();

    this.transform = `translate(${this.dims.xOffset} , ${this.margin[0]})`;
  }

  getXScale(): any {
    this.xDomain = this.getXDomain();
    const spacing = this.xDomain.length / (this.dims.width / this.barPadding + 1);
    return scaleBand().range([0, this.dims.width]).paddingInner(spacing).domain(this.xDomain);
  }

  getYScale(): any {
    this.yDomain = this.getYDomain();
    const scale = scaleLinear().range([this.dims.height, 0]).domain(this.yDomain);
    return this.roundDomains ? scale.nice() : scale;
  }

  getXDomain(): any[] {
    return this.results.map(d => d.label);
  }

  /**
   * The domain must span every running total (which can dip below zero) plus the
   * zero baseline, otherwise floating bars get clipped.
   */
  getYDomain(): [number, number] {
    const cumulatives: number[] = [0];
    let cumulative = 0;
    for (const d of this.results) {
      const isTotal = !!(d.extra && d.extra.total);
      if (!isTotal) {
        cumulative += d.value;
      }
      cumulatives.push(cumulative);
    }

    let min = this.yScaleMin !== undefined ? Math.min(this.yScaleMin, ...cumulatives) : Math.min(0, ...cumulatives);
    let max = this.yScaleMax !== undefined ? Math.max(this.yScaleMax, ...cumulatives) : Math.max(0, ...cumulatives);

    if (this.yAxisTicks && !this.yAxisTicks.some(isNaN)) {
      min = Math.min(min, ...this.yAxisTicks);
      max = Math.max(max, ...this.yAxisTicks);
    }

    return [min, max];
  }

  updateTableRows(): void {
    let cumulative = 0;
    this.tableRows = this.results.map(d => {
      const isTotal = !!(d.extra && d.extra.total);
      let delta: number;
      if (isTotal) {
        delta = cumulative;
      } else {
        delta = d.value;
        cumulative += d.value;
      }
      const type = isTotal
        ? WaterfallBarType.Total
        : delta >= 0
        ? WaterfallBarType.Increase
        : WaterfallBarType.Decrease;
      return {
        label: formatLabel(d.label ?? d.name),
        delta: this.formatValue(delta),
        cumulative: this.formatValue(cumulative),
        type
      };
    });
  }

  formatValue(value: number): string {
    if (this.dataLabelFormatting) {
      return this.dataLabelFormatting(value);
    }
    return value.toLocaleString();
  }

  onClick(data: DataItem | string) {
    this.select.emit(data);
  }

  setColors(): void {
    this.colors = new ColorHelper(this.scheme, ScaleType.Ordinal, this.colorDomain, this.customColors);
  }

  getLegendOptions(): LegendOptions {
    return {
      scaleType: ScaleType.Ordinal as any,
      colors: this.colors,
      domain: this.colorDomain,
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

  onActivate(item, fromLegend = false) {
    const idx = this.activeEntries.findIndex(d => {
      return d.name === item.name && d.value === item.value && d.series === item.series;
    });
    if (idx > -1) {
      return;
    }

    this.activeEntries = [item, ...this.activeEntries];
    this.activate.emit({ value: item, entries: this.activeEntries });
  }

  onDeactivate(item, fromLegend = false) {
    const idx = this.activeEntries.findIndex(d => {
      return d.name === item.name && d.value === item.value && d.series === item.series;
    });

    this.activeEntries.splice(idx, 1);
    this.activeEntries = [...this.activeEntries];

    this.deactivate.emit({ value: item, entries: this.activeEntries });
  }
}
