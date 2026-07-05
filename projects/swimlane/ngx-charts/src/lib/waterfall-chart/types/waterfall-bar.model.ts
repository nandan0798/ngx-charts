import { DataItem, StringOrNumberOrDate } from '../../models/chart-data.model';
import { Gradient } from '../../common/types/gradient.interface';
import { WaterfallBarType } from './waterfall-chart.enum';

/**
 * A single computed waterfall bar. In addition to the geometry shared with a
 * regular vertical bar, a waterfall bar carries the cumulative running total it
 * ends at, the delta it represents and its semantic {@link WaterfallBarType}.
 */
export interface WaterfallBar {
  ariaLabel: string;
  color: string;
  data: DataItem;
  /** The signed change this bar represents (0 for explicit total bars). */
  delta: number;
  formattedLabel: string;
  gradientStops: Gradient[];
  height: number;
  label: StringOrNumberOrDate;
  roundEdges: boolean;
  /** Running total *before* this bar was applied. */
  start: number;
  /** Running total *after* this bar was applied. */
  end: number;
  tooltipText: string;
  /** Whether this bar is an explicit total (drawn from the baseline). */
  isTotal: boolean;
  type: WaterfallBarType;
  value: number;
  width: number;
  x: number;
  y: number;
}

/**
 * A connector line joining the top of one bar to the start of the next.
 */
export interface WaterfallConnector {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * A single row of the screen-reader data-table fallback.
 */
export interface WaterfallTableRow {
  label: string;
  delta: string;
  cumulative: string;
  type: WaterfallBarType;
}
