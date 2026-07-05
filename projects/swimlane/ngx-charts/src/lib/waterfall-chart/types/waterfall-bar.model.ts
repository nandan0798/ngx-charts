import { DataItem } from '../../models/chart-data.model';
import { Gradient } from '../../common/types/gradient.interface';
import { WaterfallBarType } from './waterfall-bar-type.enum';

/**
 * Geometry + presentation model produced by the waterfall series component for one
 * bar. `value` is the delta (signed for Increase/Decrease, absolute for Total),
 * `cumulative` is the running total after this bar is applied, and `offset0`/`offset1`
 * are the domain-space endpoints used to draw the floating bar and the connector line
 * that joins it to the next bar.
 */
export interface WaterfallBar {
  ariaLabel: string;
  color: string;
  data: DataItem;
  formattedLabel: string;
  gradientStops: Gradient[];
  height: number;
  label: string;
  roundEdges: boolean;
  tooltipText: string;
  value: number;
  width: number;
  x: number;
  y: number;
  offset0: number;
  offset1: number;
  cumulative: number;
  barType: WaterfallBarType;
}
