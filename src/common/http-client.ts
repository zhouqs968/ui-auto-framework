import { APIRequestContext, request } from '@playwright/test';
import { settings } from '../config/setting';

export class HttpClient {
  private context?: APIRequestContext;

  async connect(token?: string): Promise<void> {
    this.context = await request.newContext({
      baseURL: settings.apiBaseURL,
      extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
    });
  }

  async get<T>(url: string): Promise<T> {
    if (!this.context) await this.connect();
    const response = await this.context!.get(url);
    if (!response.ok()) throw new Error(`GET ${url} 失败：${response.status()}`);
    return response.json() as Promise<T>;
  }

  async post<T>(url: string, data: unknown): Promise<T> {
    if (!this.context) await this.connect();
    const response = await this.context!.post(url, { data });
    if (!response.ok()) throw new Error(`POST ${url} 失败：${response.status()}`);
    return response.json() as Promise<T>;
  }

  async close(): Promise<void> {
    await this.context?.dispose();
  }
}
