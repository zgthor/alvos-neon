// Fit of the field in the visible page. See README.md, part "fitField".

export function fitField({ field, available, marginCss, maxScale }) {
  const scale = Math.max(0, Math.min(
    (available.width - 2 * marginCss) / field.width,
    (available.height - 2 * marginCss) / field.height,
    maxScale,
  ));
  return { scale, cssWidth: field.width * scale, cssHeight: field.height * scale };
}
