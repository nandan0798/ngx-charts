import { TestBed } from '@angular/core/testing';
import { Component, DebugElement } from '@angular/core';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { APP_BASE_HREF } from '@angular/common';

import { WaterfallChartModule } from './waterfall-chart.module';
import { WaterfallSeriesComponent } from './waterfall-series.component';
import { WaterfallBarType } from './types/waterfall-bar-type.enum';

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

/**
 * A negative-going series: after the -30 delta the running total dips below the
 * initial value; combined with an anchored Total bar this exercises the domain
 * math AND the connector geometry described in the acceptance criteria.
 */
const cashflow = [
  { name: 'Start', value: 100 },
  { name: 'Sales', value: 50 },
  { name: 'Refunds', value: -30 },
  { name: 'Fees', value: -10 },
  { name: 'Total', value: 0 }
];

@Component({
  selector: 'test-waterfall',
  template: `
    <ngx-charts-waterfall-chart
      [animations]="false"
      [view]="[600, 400]"
      [scheme]="colorScheme"
      [results]="results"
      [totals]="totals"
      [xAxis]="true"
      [yAxis]="true"
      [showTable]="showTable"
      [showConnectors]="showConnectors"
      [description]="description"
    >
    </ngx-charts-waterfall-chart>
  `,
  imports: [WaterfallChartModule]
})
class TestWaterfallComponent {
  results: any[] = cashflow;
  totals: string[] = ['Start', 'Total'];
  colorScheme = {
    domain: ['#5AA454', '#A10A28', '#C7B42C', '#AAAAAA']
  };
  showTable = true;
  showConnectors = true;
  description = 'Quarterly cashflow';
}

describe('<ngx-charts-waterfall-chart>', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NoopAnimationsModule, TestWaterfallComponent],
      providers: [{ provide: APP_BASE_HREF, useValue: '/' }]
    });
  });

  describe('cumulative math', () => {
    it('produces the correct running total sequence across positives and negatives', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const series: WaterfallSeriesComponent = fixture.debugElement.query(
        By.directive(WaterfallSeriesComponent)
      ).componentInstance;

      // Expected cumulative walk:
      //   Start(total → 100), Sales(+50 → 150), Refunds(-30 → 120), Fees(-10 → 110), Total(anchored → 110)
      const cumulatives = series.bars.map(b => b.cumulative);
      expect(cumulatives).toEqual([100, 150, 120, 110, 110]);
    });

    it('anchors explicit total bars to the baseline (offset0 === 0)', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const series: WaterfallSeriesComponent = fixture.debugElement.query(
        By.directive(WaterfallSeriesComponent)
      ).componentInstance;

      const start = series.bars[0];
      const end = series.bars[series.bars.length - 1];
      expect(start.barType).toBe(WaterfallBarType.Total);
      expect(end.barType).toBe(WaterfallBarType.Total);
      expect(start.offset0).toBe(0);
      expect(end.offset0).toBe(0);
    });

    it('classifies deltas as Increase or Decrease based on sign', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const series: WaterfallSeriesComponent = fixture.debugElement.query(
        By.directive(WaterfallSeriesComponent)
      ).componentInstance;

      const [, sales, refunds, fees] = series.bars;
      expect(sales.barType).toBe(WaterfallBarType.Increase);
      expect(refunds.barType).toBe(WaterfallBarType.Decrease);
      expect(fees.barType).toBe(WaterfallBarType.Decrease);
    });
  });

  describe('rendering', () => {
    it('renders one bar path per series entry', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const paths = fixture.debugElement.nativeElement.querySelectorAll('path.bar');
      expect(paths.length).toBe(cashflow.length);
    });

    it('renders connectors between consecutive bars when enabled', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const connectors = fixture.debugElement.nativeElement.querySelectorAll('line.waterfall-connector');
      expect(connectors.length).toBe(cashflow.length - 1);
    });

    it('omits connectors when showConnectors is false', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.componentInstance.showConnectors = false;
      fixture.detectChanges();

      const connectors = fixture.debugElement.nativeElement.querySelectorAll('line.waterfall-connector');
      expect(connectors.length).toBe(0);
    });
  });

  describe('accessibility', () => {
    it('exposes a descriptive aria-label containing category, delta, and running total on each bar', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const paths: NodeListOf<SVGPathElement> = fixture.debugElement.nativeElement.querySelectorAll('path.bar');
      const first = paths[0].getAttribute('aria-label');
      const sales = paths[1].getAttribute('aria-label');
      const refunds = paths[2].getAttribute('aria-label');

      expect(first).toBeTruthy();
      expect(first).toMatch(/Total/);
      expect(first).toMatch(/running total/i);

      expect(sales).toMatch(/Increase/);
      expect(sales).toMatch(/delta/i);
      expect(sales).toMatch(/150/);

      expect(refunds).toMatch(/Decrease/);
      expect(refunds).toMatch(/-30/);
      expect(refunds).toMatch(/120/);
    });

    it('applies role="group" and aria-describedby wiring on the chart root', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const root: SVGGElement = fixture.debugElement.nativeElement.querySelector('g.waterfall-chart');
      expect(root.getAttribute('role')).toBe('group');
      const describedBy = root.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();

      const desc: HTMLElement = fixture.debugElement.nativeElement.querySelector(`#${describedBy}`);
      expect(desc).toBeTruthy();
      expect(desc.textContent).toMatch(/Quarterly cashflow/);
    });

    it('renders a screen-reader data table with one row per bar when showTable is true', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const rows: DebugElement[] = fixture.debugElement.queryAll(By.css('.waterfall-sr-only table tbody tr'));
      expect(rows.length).toBe(cashflow.length);

      // The table lives in the visually-hidden container (sr-only clip pattern),
      // not display:none — it must stay in the accessibility tree.
      const container: HTMLElement = fixture.debugElement.nativeElement.querySelector('.waterfall-sr-only');
      expect(container).toBeTruthy();
      expect(getComputedStyle(container).display).not.toBe('none');
    });

    it('does not render the SR-only table when showTable is false and no description is set', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.componentInstance.showTable = false;
      fixture.componentInstance.description = '';
      fixture.detectChanges();

      const container: HTMLElement = fixture.debugElement.nativeElement.querySelector('.waterfall-sr-only');
      expect(container).toBeNull();
    });

    it('assigns a roving tabindex — exactly one bar has tabindex="0" after render', () => {
      const fixture = TestBed.createComponent(TestWaterfallComponent);
      fixture.detectChanges();

      const paths: NodeListOf<SVGPathElement> = fixture.debugElement.nativeElement.querySelectorAll('path.bar');
      const zeroCount = Array.from(paths).filter(p => p.getAttribute('tabindex') === '0').length;
      const negOneCount = Array.from(paths).filter(p => p.getAttribute('tabindex') === '-1').length;

      expect(zeroCount).toBe(1);
      expect(negOneCount).toBe(paths.length - 1);
    });
  });
});
