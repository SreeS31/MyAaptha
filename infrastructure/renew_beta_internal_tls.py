"""Renew the existing isolated beta TLS certificates; never disables verification."""
import argparse
import datetime
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import urllib.request


def renew():
    if os.name != 'posix' or os.geteuid() != 0:
        raise RuntimeError('Run as root on the existing beta VM')
    for key, expected in [('project/project-id', 'project-5c36c021-87c7-4cfc-833'), ('instance/name', 'myaaptha-beta')]:
        request = urllib.request.Request('http://169.254.169.254/computeMetadata/v1/' + key, headers={'Metadata-Flavor': 'Google'})
        with urllib.request.urlopen(request, timeout=3) as response:
            if response.headers.get('Metadata-Flavor') != 'Google' or response.read().decode().strip() != expected:
                raise RuntimeError('Unexpected host')
    root = Path('/opt/myaaptha-beta/runtime')
    certificates = root / 'certs'
    names = ['postgres-ca.crt', 'postgres-server.crt', 'redis-server.crt']
    for name in names + ['beta-ca.key', 'postgres-server.key', 'redis-server.key']:
        path = certificates / name
        if path.is_symlink() or not path.is_file() or certificates.resolve() != certificates:
            raise RuntimeError('Unexpected certificate path')
    def run(*args):
        subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    if all(subprocess.run(['openssl', 'x509', '-in', str(certificates / name), '-checkend', '604800', '-noout'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0 for name in names):
        print('Internal TLS certificates do not need renewal')
        return
    os.umask(0o077)
    backup = root / 'release-backups' / ('tls-' + datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ'))
    backup.mkdir(mode=0o700, parents=True)
    for name in names:
        shutil.copyfile(certificates / name, backup / name)
    compose = ['docker', 'compose', '--project-name', 'myaaptha-beta', '-f', 'docker-compose.prod.yml', '-f', 'compose.single-host.yml', '-f', 'compose.gcp-beta.yml']
    def dc(*args):
        subprocess.run(compose + list(args), cwd=root, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    with tempfile.TemporaryDirectory(prefix='tls-renew-', dir=backup) as temporary:
        staged = Path(temporary)
        ca = staged / 'postgres-ca.crt'
        run('openssl', 'req', '-x509', '-new', '-key', str(certificates / 'beta-ca.key'), '-sha256', '-days', '30', '-subj', '/CN=MyAaptha isolated beta CA', '-out', str(ca))
        for service in ['postgres', 'redis']:
            csr, ext, crt = staged / (service + '.csr'), staged / (service + '.ext'), staged / (service + '-server.crt')
            ext.write_text('subjectAltName=DNS:' + service + '\nextendedKeyUsage=serverAuth\n', encoding='utf-8')
            run('openssl', 'req', '-new', '-key', str(certificates / (service + '-server.key')), '-subj', '/CN=' + service, '-out', str(csr))
            run('openssl', 'x509', '-req', '-in', str(csr), '-CA', str(ca), '-CAkey', str(certificates / 'beta-ca.key'), '-CAcreateserial', '-days', '30', '-sha256', '-extfile', str(ext), '-out', str(crt))
            run('openssl', 'verify', '-CAfile', str(ca), '-verify_hostname', service, str(crt))
        dc('stop', 'backend')
        try:
            # Keep bind-mounted inodes and existing certificate permissions.
            for name in names:
                (certificates / name).write_bytes((staged / name).read_bytes())
            dc('restart', 'postgres', 'redis')
            dc('up', '-d', '--no-deps', '--wait', 'postgres', 'redis', 'backend')
        except Exception:
            for name in names:
                (certificates / name).write_bytes((backup / name).read_bytes())
            dc('restart', 'postgres', 'redis')
            dc('up', '-d', '--no-deps', 'backend')
            raise RuntimeError('TLS renewal failed; previous certificates restored') from None
    print('Internal TLS renewed for 30 days; existing keys and TLS verification preserved. Backup: ' + str(backup))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--renew', action='store_true', required=True)
    parser.parse_args()
    renew()
