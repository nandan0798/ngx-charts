import { NgModule } from '@angular/core';

import { BarChartModule } from '../bar-chart/bar-chart.module';
import { ChartCommonModule } from '../common/chart-common.module';
import { WaterfallChartComponent } from './waterfall-chart.component';
import { WaterfallSeriesComponent } from './waterfall-series.component';

/**
 * Waterfall chart module. Re-uses BarChartModule for `<g ngx-charts-bar>` so the
 * bar geometry, gradients, animations, and hover model stay identical to the
 * other bar charts.
 */
@NgModule({
  imports: [ChartCommonModule, BarChartModule],
  declarations: [WaterfallChartComponent, WaterfallSeriesComponent],
  exports: [WaterfallChartComponent, WaterfallSeriesComponent]
})
export class WaterfallChartModule {}
