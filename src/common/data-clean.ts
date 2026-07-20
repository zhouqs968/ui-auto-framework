import { HttpClient } from './http-client';

export class DataCleaner {
  constructor(private readonly client: HttpClient) {}

  async remove(endpoint: string, id: string): Promise<void> {
    await this.client.post(`${endpoint}/${id}/delete`, {});
  }
}
