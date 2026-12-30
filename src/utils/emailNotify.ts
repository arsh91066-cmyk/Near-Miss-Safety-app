import { auth } from '../firebase';

// Apps Script deploy karne ke baad uska /exec wala URL yahan paste karein
export const EMAIL_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzWplI5mf3ADIWN2PYCGdryQ_CK40giSD0RLXO0PPO7QF4PTYtqyV7tmNZHw3Ax54QZxQ/exec';

export function notifyNewReport(path: string): void {
  if (!EMAIL_SCRIPT_URL) return;
  void fetch(EMAIL_SCRIPT_URL, {
    method: 'POST',
    mode: 'no-cors',
    keepalive: true,
    body: JSON.stringify({ action: 'new', path }),
  }).catch(() => undefined);
}

export async function adminEmailCall(data: Record<string, unknown>): Promise<{ list?: string[] }> {
  if (!EMAIL_SCRIPT_URL) throw new Error('Email script URL set nahi hai.');
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(EMAIL_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ ...data, token }) });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error);
  return json;
}
