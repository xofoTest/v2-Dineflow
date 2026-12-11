import { describe, expect, it } from 'vitest';
import { listenErrorMessage } from './startup.js';

describe('server startup diagnostics', () => {
  it('explains how to resolve a port conflict without dumping a runtime stack trace', () => {
    const message = listenErrorMessage({ code: 'EADDRINUSE' }, 3001);
    expect(message).toContain('port 3001 is already in use');
    expect(message).toContain('set PORT to a free port');
  });

  it('reports other listen failures clearly', () => {
    expect(listenErrorMessage(new Error('permission denied'), 3001)).toContain('permission denied');
  });
});
