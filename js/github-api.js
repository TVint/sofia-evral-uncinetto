/**
 * GitHub REST API Client for Static GitHub-Native CMS
 * Uses Fine-Grained Personal Access Token with Contents (Read & Write) on the target repository.
 */

const API_BASE = 'https://api.github.com';

export class GitHubCMSClient {
  constructor({ owner, repo, token, branch = 'main' }) {
    this.owner = owner.trim();
    this.repo = repo.trim();
    this.token = token.trim();
    this.branch = branch.trim() || 'main';
  }

  get headers() {
    return {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${this.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    };
  }

  async request(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { ...this.headers, ...(options.headers || {}) },
    });

    if (!res.ok) {
      let detail = '';
      try {
        const errBody = await res.json();
        detail = errBody.message || '';
      } catch {
        detail = res.statusText;
      }
      const error = new Error(detail || `Errore GitHub API (${res.status})`);
      error.status = res.status;
      throw error;
    }

    if (res.status === 204) return null;
    return res.json();
  }

  /** Verify repository access and write permissions */
  async verifyAccess() {
    const data = await this.request(`/repos/${this.owner}/${this.repo}`);
    return {
      fullName: data.full_name,
      defaultBranch: data.default_branch || 'main',
      permissions: data.permissions || {},
    };
  }

  /** Read a file from the repository (returns decoded UTF-8 string + sha) */
  async getFile(path) {
    const data = await this.request(
      `/repos/${this.owner}/${this.repo}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(this.branch)}`
    );
    const decoded = base64ToUtf8(data.content.replace(/\n/g, ''));
    return { content: decoded, sha: data.sha };
  }

  /** Read JSON file */
  async getJson(path) {
    const { content, sha } = await this.getFile(path);
    return { data: JSON.parse(content), sha };
  }

  /** Create or update a text/JSON file */
  async putTextFile(path, textContent, message, sha = undefined) {
    const body = {
      message,
      content: utf8ToBase64(textContent),
      branch: this.branch,
    };
    if (sha) body.sha = sha;

    return this.request(
      `/repos/${this.owner}/${this.repo}/contents/${encodeRepoPath(path)}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );
  }

  /** Create or update a binary file (already base64 encoded without data URL prefix) */
  async putBinaryFile(path, base64Content, message, sha = undefined) {
    const body = {
      message,
      content: base64Content,
      branch: this.branch,
    };
    if (sha) body.sha = sha;

    return this.request(
      `/repos/${this.owner}/${this.repo}/contents/${encodeRepoPath(path)}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );
  }

  /** Delete a file from the repository (fetches its SHA first if not provided) */
  async deleteFile(path, message) {
    let sha;
    try {
      const existing = await this.request(
        `/repos/${this.owner}/${this.repo}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(this.branch)}`
      );
      sha = existing.sha;
    } catch (err) {
      if (err.status === 404) return null; // Already absent
      throw err;
    }

    return this.request(
      `/repos/${this.owner}/${this.repo}/contents/${encodeRepoPath(path)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({
          message,
          sha,
          branch: this.branch,
        }),
      }
    );
  }
}

/** Auto-detect owner & repo when hosted on GitHub Pages (<owner>.github.io/<repo>/) */
export function inferGitHubRepoFromLocation() {
  const host = window.location.hostname;
  const pathParts = window.location.pathname.split('/').filter(Boolean);

  if (host.endsWith('.github.io')) {
    const owner = host.replace('.github.io', '');
    const repo = pathParts[0] || 'sofia-evral-uncinetto';
    return { owner, repo };
  }
  return { owner: '', repo: 'sofia-evral-uncinetto' };
}

function encodeRepoPath(path) {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}
