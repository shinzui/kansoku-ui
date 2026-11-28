"""Own a disposable Kansoku backend until the dashboard driver closes stdin."""
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time
import urllib.request

# mori://shinzui/kansoku (scripts/isolated_{postgres,clickhouse}.py and
# scripts/admin_acceptance.py; artifact-level URIs pending).
checkout, binaries, evidence = map(Path, sys.argv[1:])
sys.path.insert(0, str(checkout / 'scripts'))
from admin_acceptance import owned_process
from isolated_clickhouse import apply_migrations, free_port, isolated_clickhouse
from isolated_postgres import isolated_postgres


def interrupted(*_):
    raise SystemExit('MCP dashboard fixture interrupted')


signal.signal(signal.SIGTERM, interrupted)
signal.signal(signal.SIGINT, interrupted)
os.umask(0o077)
with isolated_postgres(evidence / 'postgres') as pg:
    pg.update(KANSOKU_CH_MIGRATION_BINARY=str(binaries / 'kansoku-ch-migrate'),
              KANSOKU_PG_MIGRATION_BINARY=str(binaries / 'kansoku-migrate'))
    subprocess.run([binaries / 'kansoku-migrate', 'up'], env=pg, check=True,
                   stderr=sys.stderr, stdout=sys.stderr, timeout=60)
    os.environ.clear()
    os.environ.update(pg)
    with isolated_clickhouse(directory=evidence / 'clickhouse') as env:
        apply_migrations(env)
        env.update(KANSOKU_SERVER_PORT=str(free_port()), KANSOKU_QUEUE_NAME='mcp_ui_live',
                   KANSOKU_QUEUE_POLL_INTERVAL_SEC='1', KANSOKU_WRITER_MAX_LATENCY_MS='100',
                   OTEL_TRACES_EXPORTER='none', OTEL_METRICS_EXPORTER='none')
        server = binaries / 'kansoku-server'

        def issue(kind, account):
            value = subprocess.check_output([server, 'issue-key', '--kind', kind, '--account', account],
                                            env=env, text=True, timeout=10).splitlines()[-2]
            assert value.startswith('ksk_')
            return value

        write = issue('write', 'mcp-ui')
        service = issue('service', 'mcp-ui')
        empty = issue('service', 'mcp-ui-empty')
        base = 'http://127.0.0.1:' + env['KANSOKU_SERVER_PORT']
        with (evidence / 'service.log').open('w') as log:
            with owned_process([server], env, evidence, 'kansoku-service', stdout=log, stderr=log) as child:
                deadline = time.monotonic() + 40
                while time.monotonic() < deadline:
                    assert child.poll() is None, 'owned Kansoku service exited'
                    try:
                        with urllib.request.urlopen(base + '/health/ready', timeout=2) as response:
                            if json.load(response)['status'] == 'ok':
                                break
                    except OSError:
                        time.sleep(.1)
                else:
                    raise RuntimeError('owned Kansoku service readiness expired')
                print(json.dumps(dict(baseUrl=base, write=write, service=service, empty=empty)), flush=True)
                sys.stdin.read()
