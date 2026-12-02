// Pointer input. See README.md (A-17, task E).

const POINTER_TYPE_TOUCH = 'touch';
const RELEASE_EVENTS = ['pointerup', 'touchend'];

export function toLogical({ clientX, clientY }, rect, size) {
  return {
    x: (clientX - rect.left) * size.width / rect.width,
    y: (clientY - rect.top) * size.height / rect.height,
  };
}

export function attachPointer({ canvas, size, onPoint }) {
  function handle(event) {
    const rect = canvas.getBoundingClientRect();
    const { x, y } = toLogical(event, rect, size);
    onPoint(x, y, { type: event.pointerType, logicalPerCss: size.width / rect.width });
  }
  canvas.addEventListener('pointerdown', handle);
  return function detach() {
    canvas.removeEventListener('pointerdown', handle);
  };
}

export function attachRelease({ canvas, onRelease }) {
  function handle() {
    onRelease();
  }
  for (const type of RELEASE_EVENTS) canvas.addEventListener(type, handle);
  return function detach() {
    for (const type of RELEASE_EVENTS) canvas.removeEventListener(type, handle);
  };
}

export function pointerOptions(pointer, inputData) {
  if (pointer.type !== POINTER_TYPE_TOUCH) return { minRadius: 0 };
  return { minRadius: inputData.touchMinRadiusCss * pointer.logicalPerCss };
}
