// Queue navigation and repeat-mode rules independent of HTML video state.



const REPEAT_MODES = ['list', 'one', 'shuffle'];

function cycleRepeat(mode) {
  const index = REPEAT_MODES.indexOf(mode);
  return REPEAT_MODES[(index + 1) % REPEAT_MODES.length];
}

function nextIndex(options) {
  const length = Math.max(0, Number(options && options.length) || 0);
  const current = Number.isInteger(options && options.currentIndex)
    ? options.currentIndex
    : -1;
  const mode = options && options.mode;
  const random = typeof (options && options.random) === 'function' ? options.random : Math.random;
  if (length === 0) return -1;
  if (current < 0 || current >= length) return 0;
  if (mode === 'one') return current;
  if (mode === 'shuffle') {
    if (length === 1) return 0;
    let candidate = current;
    for (let tries = 0; tries < 24 && candidate === current; tries += 1) {
      candidate = Math.floor(random() * length);
    }
    return candidate === current ? (current + 1) % length : Math.min(length - 1, candidate);
  }
  return (current + 1) % length;
}

function prevIndex(options) {
  const length = Math.max(0, Number(options && options.length) || 0);
  const current = Number.isInteger(options && options.currentIndex)
    ? options.currentIndex
    : -1;
  const mode = options && options.mode;
  const random = typeof (options && options.random) === 'function' ? options.random : Math.random;
  if (length === 0) return -1;
  if (current < 0 || current >= length) return 0;
  if (mode === 'shuffle') {
    if (length === 1) return 0;
    let candidate = current;
    for (let tries = 0; tries < 24 && candidate === current; tries += 1) {
      candidate = Math.floor(random() * length);
    }
    return candidate === current ? (current - 1 + length) % length : Math.min(length - 1, candidate);
  }
  return (current - 1 + length) % length;
}

export {
  REPEAT_MODES,
  cycleRepeat,
  nextIndex,
  prevIndex,
};
