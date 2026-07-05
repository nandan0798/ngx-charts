/**
 * Classification used to color/label a waterfall bar. Consumed by the color scheme
 * (Ordinal), the tooltip, the legend, and the ARIA/table accessibility layer so
 * screen-reader users receive the same categorical information sighted users get
 * through color.
 */
export enum WaterfallBarType {
  Increase = 'Increase',
  Decrease = 'Decrease',
  Total = 'Total'
}
