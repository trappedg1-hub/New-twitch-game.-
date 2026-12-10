export function formatCompact(num: number): string {
  if (!Number.isFinite(num)) return '0';
  const abs = Math.floor(Math.abs(num));
  if (abs < 1000) return abs.toString();
  if (abs < 1_000_000) return (abs / 1000).toFixed(abs >= 100_000 ? 0 : 1).replace(/\.0$/, '') + 'K';
  if (abs < 1_000_000_000) return (abs / 1_000_000).toFixed(2).replace(/\.00$/, '') + 'M';
  return (abs / 1_000_000_000).toFixed(2) + 'B';
}

export function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}
