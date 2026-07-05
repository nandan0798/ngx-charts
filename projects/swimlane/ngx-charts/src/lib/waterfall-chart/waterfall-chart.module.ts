import { NgModule } from '@angular/core';
import { ChartCommonModule } from '../common/chart-common.module';
import { BarChartModule } from '../bar-chart/bar-chart.module';
import { WaterfallChartComponent } from './waterfall-chart.component';
import { WaterfallSeriesComponent } from './waterfall-series.component';

@NgModule({
  imports: [ChartCommonModule, BarChartModule],
  declarations: [WaterfallChartComponent, WaterfallSeriesComponent],
  exports: [WaterfallChartComponent, WaterfallSeriesComponent]
})
export class WaterfallChartModule {}
