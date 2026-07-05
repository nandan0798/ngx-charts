import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Inject,
  Input,
  OnChanges,
  Output,
  PLATFORM_ID,
  TemplateRef
} from '@angular/core';
import { animate, style, transition, trigger } from '@angular/animations';
import { isPlatformServer } from '@angular/common';

import { escapeLabel, formatLabel } from '../common/label.helper';
import { ColorHelper } from '../common/color.helper';
import { PlacementTypes } from '../common/tooltip/position';
import { StyleTypes } from '../common/tooltip/style.type';
import { BarOrientation } from '../common/types/bar-orientation.enum';
import { ScaleType } from '../common/types/scale-type.enum';
import { ViewDimensions } from '../common/types/view-dimension.interface';
import { DataItem } from '../models/chart-data.model';
import { WaterfallBarType } from './types/waterfall-bar-type.enum';
import { WaterfallBar } from './types/waterfall-bar.model';

@Component({
  selector: 'g[ngx-charts-waterfall-series]',
  template: `
    <svg:g *ngIf="!isSSR">
      <svg:g
        ngx-charts-bar
        *ngFor="let bar of bars; let i = index; trackBy: trackBy"
        [@animationState]="'active'"
        [@.disabled]="!animations"
        [width]="bar.width"
        [height]="bar.height"
        [x]="bar.x"
        [y]="bar.y"
        [fill]="bar.color"
        [stops]="bar.gradientStops"
        [data]="bar.data"
        [orientation]="barOrientation.Vertical"
        [roundEdges]="bar.roundEdges"
        [gradient]="gradient"
        [ariaLabel]="bar.ariaLabel"
        [isActive]="isActive(bar.data)"
        (select)="onClick($event)"
        (activate)="activate.emit($event)"
        (deactivate)="deactivate.emit($event)"
        ngx-tooltip
        [tooltipDisabled]="tooltipDisabled"
        [tooltipPlacement]="tooltipPlacement"
        [tooltipType]="tooltipType"
        [tooltipTitle]="tooltipTemplate ? undefined : bar.tooltipText"
        [tooltipTemplate]="tooltipTemplate"
        [tooltipContext]="bar.data"
        [noBarWhenZero]="false"
        [animations]="animations"
      ></svg:g>
    </svg:g>
    <svg:g *ngIf="isSSR">
      <svg:g
        ngx-charts-bar
        *ngFor="let bar of bars; let i = index; trackBy: trackBy"
        [width]="bar.width"
        [height]="bar.height"
        [x]="bar.x"
        [y]="bar.y"
        [fill]="bar.color"
        [stops]="bar.gradientStops"
        [data]="bar.data"
        [orientation]="barOrientation.Vertical"
        [roundEdges]="bar.roundEdges"
        [gradient]="gradient"
        [ariaLabel]="bar.ariaLabel"
        [isActive]="isActive(bar.data)"
        (select)="onClick($event)"
        (activate)="activate.emit($event)"
        (deactivate)="deactivate.emit($event)"
        ngx-tooltip
        [tooltipDisabled]="tooltipDisabled"
        [tooltipPlacement]="tooltipPlacement"
        [tooltipType]="tooltipType"
        [tooltipTitle]="tooltipTemplate ? undefined : bar.tooltipText"
        [tooltipTemplate]="tooltipTemplate"
        [tooltipContext]="bar.data"
        [noBarWhenZero]="false"
        [animations]="animations"
      ></svg:g>
    </svg:g>
    <svg:g *ngIf="showConnectors && connectors.length > 0" class="waterfall-connectors" aria-hidden="true">
      <svg:line
        *ngFor="let c of connectors; trackBy: trackConnectorBy"
        class="waterfall-connector"
        [attr.x1]="c.x1"
        [attr.y1]="c.y1"
        [attr.x2]="c.x2"
        [attr.y2]="c.y2"
        stroke="currentColor"
        stroke-dasharray="3 3"
        stroke-opacity="0.6"
        stroke-width="1"
      ></svg:line>
    </svg:g>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('animationState', [
      transition(':leave', [
        style({
          opacity: 1
        }),
        animate(500, style({ opacity: 0 }))
      ])
    ])
  ],
  standalone: false
})
export class WaterfallSeriesComponent implements OnChanges {
  @Input() dims: ViewDimensions;
  @Input() series: DataItem[];
  @Input() xScale;
  @Input() yScale;
  @Input() colors: ColorHelper;
  @Input() gradient: boolean;
  @Input() activeEntries: DataItem[];
  @Input() tooltipDisabled: boolean = false;
  @Input() tooltipTemplate: TemplateRef<any>;
  @Input() roundEdges: boolean;
  @Input() animations: boolean = true;
  @Input() showConnectors: boolean = true;
  @Input() totals: string[] = [];
  @Input() dataLabelFormatting: any;

  @Output() select: EventEmitter<DataItem> = new EventEmitter();
  @Output() activate = new EventEmitter();
  @Output() deactivate = new EventEmitter();
  @Output() barsComputed = new EventEmitter<WaterfallBar[]>();

  bars: WaterfallBar[] = [];
  connectors: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  tooltipPlacement: PlacementTypes;
  tooltipType: StyleTypes;
  barOrientation = BarOrientation;
  isSSR = false;

  constructor(@Inject(PLATFORM_ID) private platformId: any) {}

  ngOnInit() {
    if (isPlatformServer(this.platformId)) {
      this.isSSR = true;
    }
  }

  ngOnChanges(): void {
    this.update();
  }

  update(): void {
    this.updateTooltipSettings();

    const width = this.series.length ? Math.round(this.xScale.bandwidth()) : 0;
    const totalSet = new Set((this.totals || []).map(String));

    // Cumulative math: walk the series once, building offset0/offset1 pairs.
    // - Increase/Decrease bars float from the running total to running total + delta.
    // - Total bars anchor to the baseline (0) and extend up to the running total,
    //   which is treated as an absolute checkpoint rather than a delta.
    let running = 0;
    this.bars = this.series.map((d, i) => {
      const label = (d.label ?? d.name) as any;
      const stringLabel = String(label);
      const formattedLabel = formatLabel(label);
      const rawValue = d.value ?? 0;
      const isTotal = totalSet.has(stringLabel);

      let offset0: number;
      let offset1: number;
      let delta: number;
      let barType: WaterfallBarType;

      if (isTotal) {
        // Total bars anchor to the baseline and represent an absolute checkpoint.
        // - Starting total: series item supplies the initial value; we seed `running`
        //   from it so subsequent deltas walk from that anchor.
        // - Ending total: caller usually sets value=0 and we render the accumulated
        //   running total.
        offset0 = 0;
        if (rawValue !== 0) {
          running = rawValue;
        }
        offset1 = running;
        delta = running;
        barType = WaterfallBarType.Total;
      } else {
        delta = rawValue;
        offset0 = running;
        offset1 = running + delta;
        running = offset1;
        barType = delta >= 0 ? WaterfallBarType.Increase : WaterfallBarType.Decrease;
      }

      const top = Math.max(offset0, offset1);
      const bottom = Math.min(offset0, offset1);
      const y = this.yScale(top);
      const height = Math.abs(this.yScale(bottom) - this.yScale(top));
      const x = this.xScale(stringLabel);

      const color = this.colors.getColor(barType);

      const cumulative = isTotal ? running : offset1;
      const deltaText = this.dataLabelFormatting ? this.dataLabelFormatting(delta) : delta.toLocaleString();
      const cumulativeText = this.dataLabelFormatting
        ? this.dataLabelFormatting(cumulative)
        : cumulative.toLocaleString();

      const ariaLabel = `${formattedLabel}, ${barType}, ${
        isTotal ? 'total' : 'delta'
      } ${deltaText}, running total ${cumulativeText}`;

      const tooltipText = this.tooltipDisabled
        ? undefined
        : `
        <span class="tooltip-label">${escapeLabel(formattedLabel)} (${barType})</span>
        <span class="tooltip-val">Δ ${escapeLabel(deltaText)} · Σ ${escapeLabel(cumulativeText)}</span>
      `;

      return {
        value: delta,
        label: stringLabel,
        data: d,
        formattedLabel,
        width,
        height,
        x,
        y,
        offset0,
        offset1,
        cumulative,
        barType,
        color,
        gradientStops: undefined,
        roundEdges: this.roundEdges,
        ariaLabel,
        tooltipText
      };
    });

    this.buildConnectors();
    this.barsComputed.emit(this.bars);
  }

  /**
   * Connectors join the top edge (in screen space) of bar N to the start of bar N+1.
   * We take the endpoint of each bar in domain space (offset1 for deltas, the running
   * total for totals) and project it through yScale, so connectors stay correct when
   * the running total dips below zero and when the domain includes negatives.
   */
  private buildConnectors(): void {
    this.connectors = [];
    if (!this.showConnectors) return;

    for (let i = 0; i < this.bars.length - 1; i++) {
      const a = this.bars[i];
      const b = this.bars[i + 1];
      const endValue = a.barType === WaterfallBarType.Total ? a.cumulative : a.offset1;
      const y = this.yScale(endValue);
      this.connectors.push({
        x1: a.x,
        y1: y,
        x2: b.x + b.width,
        y2: y
      });
      // Trim the connector so it starts at the right edge of bar A and ends at the
      // left edge of bar B — the visual expectation for waterfall connectors.
      const last = this.connectors[this.connectors.length - 1];
      last.x1 = a.x + a.width;
      last.x2 = b.x;
    }
  }

  updateTooltipSettings(): void {
    this.tooltipPlacement = this.tooltipDisabled ? undefined : PlacementTypes.Top;
    this.tooltipType = this.tooltipDisabled ? undefined : StyleTypes.tooltip;
  }

  isActive(entry: DataItem): boolean {
    if (!this.activeEntries) return false;
    return this.activeEntries.some(active => entry.name === active.name && entry.value === active.value);
  }

  onClick(data: DataItem): void {
    this.select.emit(data);
  }

  trackBy(index: number, bar: WaterfallBar): string {
    return bar.label;
  }

  trackConnectorBy(index: number): number {
    return index;
  }

  // Referenced by the parent chart's setColors() to know the ordinal legend domain.
  static readonly categoryDomain: WaterfallBarType[] = [
    WaterfallBarType.Increase,
    WaterfallBarType.Decrease,
    WaterfallBarType.Total
  ];

  // Silences ScaleType unused-import warning if ever tree-shaken through re-exports.
  private readonly _scaleTypeRef = ScaleType;
}
