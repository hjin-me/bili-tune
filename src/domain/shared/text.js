// Text and display helpers with no platform dependencies.



function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cleanString(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength || 500);
}

/** Accept "4:30", "1:02:03" or (rarely) a numeric number of seconds. */
function parseDuration(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value));
  }
  if (typeof value !== 'string') return 0;
  const parts = value.trim().split(':');
  if (!parts.length || parts.length > 3) return 0;
  const nums = parts.map((part) => Number(part));
  if (nums.some((part) => !Number.isFinite(part) || part < 0)) return 0;
  return Math.floor(nums.reduce((total, part) => total * 60 + part, 0));
}

function formatTime(value) {
  let seconds = Math.floor(Number(value) || 0);
  if (seconds < 0) seconds = 0;
  const hours = Math.floor(seconds / 3600);
  seconds -= hours * 3600;
  const minutes = Math.floor(seconds / 60);
  seconds -= minutes * 60;
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`;
  return `${minutes}:${ss}`;
}

function trimFixed(value, digits) {
  return value.toFixed(digits).replace(/\.0+$/, '');
}

function formatCount(value) {
  const n = Number(value) || 0;
  if (n >= 100000000) return `${trimFixed(n / 100000000, 1)}亿`;
  if (n >= 10000) return `${trimFixed(n / 10000, 1)}万`;
  return Math.round(n).toLocaleString('zh-CN');
}

export {
  clamp,
  cleanString,
  parseDuration,
  formatTime,
  formatCount,
};
