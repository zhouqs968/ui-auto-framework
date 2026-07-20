import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

export interface LocatorStrategy {
  type: 'testid' | 'role' | 'css' | 'xpath' | 'text';
  value: string;
  role?: string;
}

export interface LocatorRecord {
  elementId: string;
  page: string;
  description: string;
  strategies: LocatorStrategy[];
  status: 'formal' | 'staging';
}

export interface HealStrategy {
  id: string;
  errorPattern: string;
  actions: string[];
  maxRetries: number;
  status: 'formal' | 'staging';
}

function loadYamlDir<T>(dir: string): T[] {
  const full = path.resolve(dir);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full)
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .flatMap((file) => {
      const raw = fs.readFileSync(path.join(full, file), 'utf8');
      const data = yaml.load(raw);
      return Array.isArray(data) ? data : [data];
    }) as T[];
}

export class KnowledgeBase {
  getLocator(elementId: string): LocatorRecord | undefined {
    return loadYamlDir<LocatorRecord>('knowledge/elements').find((x) => x.elementId === elementId);
  }

  getHealStrategies(): HealStrategy[] {
    return loadYamlDir<HealStrategy>('knowledge/exceptions');
  }
}
