import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { APP_BASE_HREF } from '@angular/common';

import { WaterfallChartModule } from './waterfall-chart.module';
import { WaterfallChartComponent } from './waterfall-chart.component';
import { WaterfallSeriesComponent } from './waterfall-series.component';
import { WaterfallBarType } from './types/waterfall-chart.enum';

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

@Component({
  selector: 'test-component',
  template: `
    <ngx-charts-waterfall-chart
      [animations]="false"
      [view]="[600, 400]"
      [scheme]="colorScheme"
      [results]="results"
      [xAxis]="true"
      [yAxis]="true"
      [showTable]="showTable"
    >
    </ngx-charts-waterfall-chart>
  `,
  imports: [WaterfallChartModule]
})
class TestComponent {
  results: any[] = [
    { name: 'Start', value: 100 },
    { name: 'Up', value: 50 },
    { name: 'Down', value: -30 },
    { name: 'Total', value: 0, extra: { total: true } }
  ];
  showTable = true;
  colorScheme = {
    domain: ['#5AA454', '#A10A28', '#C7B42C', '#AAAAAA']
  };
}

function build(overrides: Partial<TestComponent> = {}) {
  TestBed.configureTestingModule({
    imports: [NoopAnimationsModule, TestComponent],
    providers: [{ provide: APP_BASE_HREF, useValue: '/' }]
  });
  const fixture = TestBed.createComponent(TestComponent);
  Object.assign(fixture.componentInstance, overrides);
  fixture.detectChanges();
  return fixture;
}

const NEGATIVE_SERIES = [
  { name: 'Start', value: 50 },
  { name: 'Big drop', value: -120 },
  { name: 'Recover', value: 40 }
];

describe('<ngx-charts-waterfall-chart>', () => {
  describe('basic setup', () => {
    it('should set the svg width and height', () => {
      const fixture = build();
      const svg = fixture.debugElement.nativeElement.querySelector('svg');
      expect(svg.getAttribute('width')).toBe('600');
      expect(svg.getAttribute('height')).toBe('400');
    });

    it('should render one bar per data point', () => {
      const fixture = build();
      const bars = fixture.debugElement.nativeElement.querySelectorAll('path.bar');
      expect(bars.length).toEqual(4);
    });
  });

  describe('cumulative math', () => {
    it('should compute running start/end totals for each bar', () => {
      const fixture = build();
      const series = fixture.debugElement.query(By.directive(WaterfallSeriesComponent))
        .componentInstance as WaterfallSeriesComponent;
      const bars = series.bars;

      // Start: 0 -> 100
      expect(bars[0].start).toBe(0);
      expect(bars[0].end).toBe(100);
      // Up: 100 -> 150
      expect(bars[1].start).toBe(100);
      expect(bars[1].end).toBe(150);
      // Down: 150 -> 120
      expect(bars[2].start).toBe(150);
      expect(bars[2].end).toBe(120);
    });

    it('should draw an explicit total bar from the baseline to the running total', () => {
      const fixture = build();
      const series = fixture.debugElement.query(By.directive(WaterfallSeriesComponent))
        .componentInstance as WaterfallSeriesComponent;
      const total = series.bars[3];

      expect(total.isTotal).toBe(true);
      expect(total.type).toBe(WaterfallBarType.Total);
      expect(total.start).toBe(0);
      expect(total.end).toBe(120); // 100 + 50 - 30
    });

    it('should classify rising and falling bars', () => {
      const fixture = build();
      const series = fixture.debugElement.query(By.directive(WaterfallSeriesComponent))
        .componentInstance as WaterfallSeriesComponent;
      const [start, up, down] = series.bars;

      expect(start.type).toBe(WaterfallBarType.Increase);
      expect(up.type).toBe(WaterfallBarType.Increase);
      expect(down.type).toBe(WaterfallBarType.Decrease);
    });

    it('should span a y-domain that includes negative running totals', () => {
      const fixture = build({ results: NEGATIVE_SERIES });

      const chart = fixture.debugElement.query(By.directive(WaterfallChartComponent))
        .componentInstance as WaterfallChartComponent;

      // running totals: 50, -70, -30 -> domain min must be <= -70
      expect(chart.yDomain[0]).toBeLessThanOrEqual(-70);
      expect(chart.yDomain[1]).toBeGreaterThanOrEqual(50);
    });
  });

  describe('connectors', () => {
    it('should render a connector between each consecutive bar', () => {
      const fixture = build();
      const connectors = fixture.debugElement.nativeElement.querySelectorAll('line.waterfall-connector');
      // 4 bars -> 3 connectors
      expect(connectors.length).toEqual(3);
    });

    it('should keep connectors correct when the running total goes negative', () => {
      const fixture = build({ results: NEGATIVE_SERIES });

      const series = fixture.debugElement.query(By.directive(WaterfallSeriesComponent))
        .componentInstance as WaterfallSeriesComponent;

      // The connector after the first bar must sit at the yScale of its end (50).
      const yScale = series.yScale;
      expect(series.connectors[0].y1).toBeCloseTo(yScale(50), 5);
      // The connector after the drop must sit at the yScale of -70.
      expect(series.connectors[1].y1).toBeCloseTo(yScale(-70), 5);
    });
  });

  describe('accessibility', () => {
    it('should expose a descriptive aria-label with label, delta and running total', () => {
      const fixture = build();
      const series = fixture.debugElement.query(By.directive(WaterfallSeriesComponent))
        .componentInstance as WaterfallSeriesComponent;

      expect(series.bars[1].ariaLabel).toContain('Up');
      expect(series.bars[1].ariaLabel).toContain('increase');
      expect(series.bars[1].ariaLabel).toContain('150'); // running total
      expect(series.bars[2].ariaLabel).toContain('decrease');
    });

    it('should give the first bar a roving tabindex of 0 and the rest -1', () => {
      const fixture = build();
      const bars = fixture.debugElement.nativeElement.querySelectorAll('path.bar');
      expect(bars[0].getAttribute('tabindex')).toBe('0');
      expect(bars[1].getAttribute('tabindex')).toBe('-1');
    });

    it('should render a visually-hidden data table associated with the chart', () => {
      const fixture = build();
      const table = fixture.debugElement.nativeElement.querySelector('table.ngx-charts-sr-only');
      expect(table).toBeTruthy();

      const chartGroup = fixture.debugElement.nativeElement.querySelector('g.waterfall-chart');
      expect(chartGroup.getAttribute('aria-describedby')).toBe(table.getAttribute('id'));

      // header row + 4 data rows
      const rows = table.querySelectorAll('tbody tr');
      expect(rows.length).toEqual(4);
    });

    it('should not render the data table when showTable is false', () => {
      const fixture = build({ showTable: false });

      const table = fixture.debugElement.nativeElement.querySelector('table.ngx-charts-sr-only');
      expect(table).toBeFalsy();
    });
  });
});
