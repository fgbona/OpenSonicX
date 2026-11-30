/**
 * Windowed-sinc sample-rate conversion for short impulse responses: the first `outLen` samples of `x`
 * (at `src` Hz) at `dst` Hz, input before 0 and past its end being silence. The kernel is a Blackman
 * windowed sinc 16 zero crossings wide each side, low-passed at the lower of the two Nyquist
 * frequencies, so it is linear phase (the IR keeps its timing). Gain is scaled by src/dst so the
 * response of the filter (its DC sum) is the same at both rates.
 *
 * ponytail: direct O(outLen * kernel) convolution and a fixed window (about 74 dB stop band): fine for
 * IRs of a few thousand samples; for long inputs or a steeper cut-off use an FFT or a polyphase bank.
 */
const ZERO_CROSSINGS = 16;

const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const blackman = (u: number) => 0.42 + 0.5 * Math.cos(Math.PI * u) + 0.08 * Math.cos(2 * Math.PI * u); // u in [-1, 1]

export function sincResample(x: ArrayLike<number>, src: number, dst: number, outLen: number): Float64Array {
  const cutoff = Math.min(1, dst / src); // in cycles per source sample, relative to the source Nyquist
  const half = ZERO_CROSSINGS / cutoff; // kernel half width in source samples
  return Float64Array.from({ length: outLen }, (_, j) => {
    const pos = (j * src) / dst;
    let sum = 0;
    for (let i = Math.max(0, Math.ceil(pos - half)); i <= Math.min(x.length - 1, Math.floor(pos + half)); i++) {
      const d = pos - i;
      sum += (x[i] as number) * cutoff * sinc(cutoff * d) * blackman(d / half);
    }
    return (sum * src) / dst;
  });
}
