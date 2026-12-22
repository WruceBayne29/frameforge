import { utilisationColor } from '../../model3d';

/**
 * A utilisation ratio: a square swatch in the ramp colour next to the figure, so the number
 * always reads in the text colour (a coloured pill fails contrast at the ochre end).
 */
export function Util({ value }: { value: number }) {
  const fail = value > 1;
  return (
    <span className={`badge${fail ? ' fail' : ''}`}>
      <i style={{ background: utilisationColor(value) }} aria-hidden="true" />
      {value.toFixed(2)}
    </span>
  );
}
