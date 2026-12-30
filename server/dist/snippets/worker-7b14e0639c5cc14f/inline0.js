
let abort, warned;
import('cloudflare:workers').then((m) => { abort = m.abortIsolate; }, () => {});
export function abortIsolate(reason) {
  if (abort) return abort(reason);
  if (warned) return;
  warned = true;
  console.warn('abortIsolate() is not available, which needs workerd 1.20260429.1 or later: the aborted WebAssembly instance stays in place, and every later request to it will fail');
}
