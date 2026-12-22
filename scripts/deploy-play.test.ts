import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const scriptPath = path.resolve(process.cwd(), 'scripts', 'deploy-play.mjs');

function runDeploy(args: string[]) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

describe('deploy-play Argumente und Sicherheitsabfragen', () => {
  it('verlangt für den Production-Track ein explizites --status', () => {
    const result = runDeploy(['--track', 'production']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('muss --status explizit angegeben werden');
  });

  it('verlangt für Production ohne Terminal eine Bestätigung per --yes', () => {
    const result = runDeploy(['--track', 'production', '--status', 'completed']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('erfordert eine Bestätigung');
  });

  it('weist unbekannte Tracks ab', () => {
    const result = runDeploy(['--track', 'unbekannt']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Ungültiger Track');
  });

  it('verlangt für inProgress einen Rollout-Anteil', () => {
    const result = runDeploy(['--track', 'production', '--status', 'inProgress', '--yes']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('--user-fraction');
  });
});
