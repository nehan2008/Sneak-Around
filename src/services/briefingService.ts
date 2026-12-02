import type {BriefingRequest, BriefingResponse} from '../shared/types';

export async function fetchTacticalBriefing(
  payload: BriefingRequest,
): Promise<BriefingResponse> {
  const res = await fetch('/api/briefing', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to load tactical briefing.');
  }
  return data as BriefingResponse;
}
