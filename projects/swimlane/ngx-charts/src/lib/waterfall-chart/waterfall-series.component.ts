import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  ChangeDetectionStrategy,
  TemplateRef,
  PLATFORM_ID,
  Inject
} from '@angular/core';
import { trigger, style, animate, transition } from '@angular/animations';
import { isPlatformServer } from '@angular/common';

import { formatLabel, escapeLabel } from '../common/label.helper';
import { DataItem, StringOrNumberOrDate } from '../models/chart-data.model';
import { PlacementTypes } from '../common/tooltip/position';
import { StyleTypes } from '../common/tooltip/style.type';
import { ColorHelper } from '../common/color.helper';
import { ViewDimensions } from '../common/types/view-dimension.interface';
import { BarOrientation } from '../common/types/bar-orientation.enum';
import { WaterfallBar, WaterfallConnector } from './types/waterfall-bar.model';
import { WaterfallBarType } from './types/waterfall-chart.enum';

@Component({
  selector: 'g[ngx-charts-waterfall-series]',
  template: `
    <svg:g *ngIf="!isSSR">
      <svg:line
        *ngFor="let connector of connectors; trackBy: trackConnectorBy"
        class="waterfall-connector"
        [attr.x1]="connector.x1"
        [attr.y1]="connector.y1"
        [attr.x2]="connector.x2"
        [attr.y2]="connector.y2"
      />
      <svg:g
        ngx-charts-bar
        *ngFor="let bar of bars; let i = index; trackBy: trackBy"
        [@animationState]="'active'"
        [@.disabled]="!animations"
        class="waterfall-bar"
        [class.increase]="bar.type === barType.Increase"
        [class.decrease]="bar.type === barType.Decrease"
        [class.total]="bar.type === barType.Total"
        [tabIndex]="i === 0 ? 0 : -1"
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
        (keydown)="onKeyDown($event, i)"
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
      <svg:line
        *ngFor="let connector of connectors; trackBy: trackConnectorBy"
        class="waterfall-connector"
        [attr.x1]="connector.x1"
        [attr.y1]="connector.y1"
        [attr.x2]="connector.x2"
        [attr.y2]="connector.y2"
      />
      <svg:g
        ngx-charts-bar
        *ngFor="let bar of bars; let i = index; trackBy: trackBy"
        class="waterfall-bar"
        [class.increase]="bar.type === barType.Increase"
        [class.decrease]="bar.type === barType.Decrease"
        [class.total]="bar.type === barType.Total"
        [attr.tabindex]="i === 0 ? 0 : -1"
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
  @Input() showTotal: boolean = false;
  @Input() dataLabelFormatting: any;

  @Output() select: EventEmitter<DataItem> = new EventEmitter();
  @Output() activate = new EventEmitter();
  @Output() deactivate = new EventEmitter();

  tooltipPlacement: PlacementTypes;
  tooltipType: StyleTypes;

  bars: WaterfallBar[];
  connectors: WaterfallConnector[] = [];

  barOrientation = BarOrientation;
  barType = WaterfallBarType;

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

    let width = 0;
    if (this.series.length) {
      width = this.xScale.bandwidth();
    }
    width = Math.round(width);

    let cumulative = 0;

    this.bars = this.series.map(d => {
      const value = d.value as number;
      const label = this.getLabel(d);
      const formattedLabel = formatLabel(label);
      const isTotal = !!(d.extra && d.extra.total);

      let start: number;
      let end: number;
      let delta: number;

      if (isTotal) {
        // An explicit total bar floats from the baseline up to the current
        // running total; it does not contribute its own delta.
        start = 0;
        end = cumulative;
        delta = cumulative;
      } else {
        start = cumulative;
        end = cumulative + value;
        delta = value;
        cumulative = end;
      }

      const type = this.getBarType(delta, isTotal);

      const bar: WaterfallBar = {
        value,
        label,
        roundEdges: this.roundEdges,
        data: d,
        width,
        formattedLabel,
        height: Math.abs(this.yScale(start) - this.yScale(end)),
        x: this.xScale(label),
        y: Math.min(this.yScale(start), this.yScale(end)),
        start,
        end,
        delta,
        isTotal,
        type,
        color: this.colors.getColor(type),
        // Waterfall bars are coloured by an ordinal category, so we let the bar
        // component derive its own gradient from the solid fill rather than
        // building linear stops (which assume a numeric domain).
        gradientStops: undefined,
        ariaLabel: '',
        tooltipText: ''
      };

      bar.ariaLabel = this.getAriaLabel(bar);
      bar.tooltipText = this.tooltipDisabled ? undefined : this.getTooltipText(bar);

      return bar;
    });

    this.updateConnectors();
  }

  updateConnectors(): void {
    this.connectors = [];
    for (let i = 0; i < this.bars.length - 1; i++) {
      const bar = this.bars[i];
      const next = this.bars[i + 1];
      // Join the top of the running total after this bar to the point where
      // the next bar begins. The `end` of the current bar is always the level
      // the connector must sit at, which stays correct when totals go negative.
      const y = this.yScale(bar.end);
      this.connectors.push({
        x1: bar.x,
        y1: y,
        x2: next.x + next.width,
        y2: y
      });
    }
  }

  getBarType(delta: number, isTotal: boolean): WaterfallBarType {
    if (isTotal) {
      return WaterfallBarType.Total;
    }
    return delta >= 0 ? WaterfallBarType.Increase : WaterfallBarType.Decrease;
  }

  getAriaLabel(bar: WaterfallBar): string {
    const delta = this.formatValue(bar.delta);
    const cumulative = this.formatValue(bar.end);
    if (bar.isTotal) {
      return `${bar.formattedLabel}: total ${cumulative}`;
    }
    const direction = bar.type === WaterfallBarType.Increase ? 'increase' : 'decrease';
    return `${bar.formattedLabel}: ${direction} of ${delta}, running total ${cumulative}`;
  }

  getTooltipText(bar: WaterfallBar): string {
    const deltaLabel = bar.isTotal ? 'Total' : 'Delta';
    return `
      <span class="tooltip-label">${escapeLabel(bar.formattedLabel)}</span>
      <span class="tooltip-val">${deltaLabel}: ${escapeLabel(this.formatValue(bar.delta))}</span>
      <span class="tooltip-val">Cumulative: ${escapeLabel(this.formatValue(bar.end))}</span>
    `;
  }

  formatValue(value: number): string {
    if (this.dataLabelFormatting) {
      return this.dataLabelFormatting(value);
    }
    return value.toLocaleString();
  }

  updateTooltipSettings(): void {
    this.tooltipPlacement = this.tooltipDisabled ? undefined : PlacementTypes.Top;
    this.tooltipType = this.tooltipDisabled ? undefined : StyleTypes.tooltip;
  }

  isActive(entry: DataItem): boolean {
    if (!this.activeEntries) return false;

    const item = this.activeEntries.find(active => {
      return entry.name === active.name && entry.value === active.value;
    });

    return item !== undefined;
  }

  onClick(data: DataItem): void {
    this.select.emit(data);
  }

  /**
   * Roving tab order: arrow keys move focus between bars, Home/End jump to the
   * ends, and Enter/Space select the focused bar.
   */
  onKeyDown(event: KeyboardEvent, index: number): void {
    let target: number | null = null;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        target = Math.min(index + 1, this.bars.length - 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        target = Math.max(index - 1, 0);
        break;
      case 'Home':
        target = 0;
        break;
      case 'End':
        target = this.bars.length - 1;
        break;
      case 'Enter':
      case ' ':
        this.select.emit(this.bars[index].data);
        event.preventDefault();
        return;
      default:
        return;
    }

    event.preventDefault();
    const bars = (event.currentTarget as Element).closest('g[ngx-charts-waterfall-series]');
    if (bars) {
      const focusable = bars.querySelectorAll<HTMLElement>('path.bar');
      const el = focusable[target];
      if (el) {
        el.focus();
      }
    }
  }

  getLabel(dataItem: DataItem): StringOrNumberOrDate {
    if (dataItem.label) {
      return dataItem.label;
    }
    return dataItem.name;
  }

  trackBy(index: number, bar: WaterfallBar): string {
    return `${bar.label}`;
  }

  trackConnectorBy(index: number): number {
    return index;
  }
}
