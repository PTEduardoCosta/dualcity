export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export const round2 = (value: number) => Math.round(value * 100) / 100;
