/**
 * Kaynak depoların Actions iş akışlarını tarayıcıdan tetikler.
 * Jeton yalnızca bu tarayıcıda (`pt.gh.token.v1`) tutulur, yedeğe ve dışa aktarıma girmez.
 */

export interface WorkflowSource {
  repo: string;
  file: string;
  branch: string;
  label: string;
  detail: string;
}

export const SOURCES: WorkflowSource[] = [
  {
    repo: 'fkcengizhan-crypto/piyasa_verileri',
    file: 'piyasa_verileri.yml',
    branch: 'main',
    label: 'piyasa_verileri',
    detail: 'Fiyatlar, fonlar, döviz, altın, kripto',
  },
  {
    repo: 'fkcengizhan-crypto/BistTemelVeriler',
    file: 'daily-data.yml',
    branch: 'main',
    label: 'BistTemelVeriler',
    detail: 'BIST temel verileri ve sektör özetleri',
  },
];

const TOKEN_KEY = 'pt.gh.token.v1';

export function actionsUrl(source: WorkflowSource): string {
  return `https://github.com/${source.repo}/actions/workflows/${source.file}`;
}

export function repoUrl(source: WorkflowSource): string {
  return `https://github.com/${source.repo}`;
}

export function loadToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token.trim());
  } catch {
    // depolama kapalıysa jeton tutulmaz, oturum boyunca bellekte kalır
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // yoksay
  }
}

export class DispatchError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'DispatchError';
  }
}

/**
 * `workflow_dispatch` tetikler. Başarıda 204 döner; gövde yok.
 * 404 genelde jetonun o depoya erişimi olmadığı anlamına gelir.
 */
export async function dispatchWorkflow(source: WorkflowSource, token: string): Promise<void> {
  const clean = token.trim();
  if (!clean) throw new DispatchError('Jeton yok.', 0);

  let response: Response;
  try {
    response = await fetch(
      `https://api.github.com/repos/${source.repo}/actions/workflows/${source.file}/dispatches`,
      {
        method: 'POST',
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${clean}`,
          'content-type': 'application/json',
          'x-github-api-version': '2022-11-28',
        },
        body: JSON.stringify({ ref: source.branch }),
      },
    );
  } catch {
    throw new DispatchError('Ağ hatası: GitHub’a ulaşılamadı.', 0);
  }

  if (response.status === 204) return;
  if (response.status === 401) throw new DispatchError('Jeton geçersiz (401).', 401);
  if (response.status === 403) {
    throw new DispatchError('Jeton yetkisiz (403) — Actions: yazma izni gerekli.', 403);
  }
  if (response.status === 404) {
    throw new DispatchError('Depo bulunamadı ya da jetonun bu depoya erişimi yok (404).', 404);
  }
  throw new DispatchError(`GitHub ${response.status} döndü.`, response.status);
}
