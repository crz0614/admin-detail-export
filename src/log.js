export function createLogger({ silent = false } = {}) {
  return {
    info(message) {
      if (!silent) console.log(message);
    },
    warn(message) {
      if (!silent) console.warn(message);
    },
    error(message) {
      console.error(message);
    },
  };
}
