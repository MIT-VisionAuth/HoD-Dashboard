/* One entry point for all HOD data. Production reuses the shared request layer (timeouts, CSRF, errors).
   The server must derive the department from the session – the browser never sends one. */
import { request, isDemo } from './api.js';
export { isDemo };
const READS = ['profile', 'snapshot', 'audit_log', 'notifications', 'preferences'];

export async function rpc(name, args = {}) {
  if (isDemo) return (await import('./hod-data.js')).call(name, args);
  const query = READS.includes(name) ? new URLSearchParams(args).toString() : '';
  if (READS.includes(name)) return request('GET', `/api/hod/${name}${query ? `?${query}` : ''}`);
  if (args.file) {
    const { file, ...rest } = args, body = new FormData();
    body.append('payload', JSON.stringify(rest)); body.append('file', file);
    return request('POST', `/api/hod/${name}`, { body });
  }
  return request('POST', `/api/hod/${name}`, { body: args });
}
