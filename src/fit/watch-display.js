// Watches the window size and the pixel ratio. See README.md, part "watchDisplay".

const resolutionQuery = (ratio) => `(resolution: ${ratio}dppx)`;

export function watchDisplay({ win, onChange }) {
  let query = null;

  // A resolution query fires `change` one time, when the ratio leaves its value.
  // So each change makes a new query with the current ratio.
  function listenToRatio() {
    query = win.matchMedia(resolutionQuery(win.devicePixelRatio || 1));
    query.addEventListener('change', handleRatioChange);
  }

  function handleRatioChange() {
    query.removeEventListener('change', handleRatioChange);
    listenToRatio();
    onChange();
  }

  function handleResize() {
    onChange();
  }

  win.addEventListener('resize', handleResize);
  listenToRatio();

  return function stop() {
    win.removeEventListener('resize', handleResize);
    query.removeEventListener('change', handleRatioChange);
  };
}
