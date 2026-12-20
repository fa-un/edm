export function isMissingPathError(error) {
  return error?.code === 'ENOENT';
}

export function isConnectionRefused(error) {
  return error?.code === 'ECONNREFUSED' || /\bECONNREFUSED\b/.test(error?.message ?? '');
}
